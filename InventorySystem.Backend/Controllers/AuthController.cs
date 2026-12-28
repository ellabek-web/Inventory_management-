using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class AuthController : ControllerBase
{
    private readonly InventoryDbContext _db;
    private readonly IPasswordHasher<AppUser> _passwordHasher;
    private readonly IConfiguration _configuration;

    public AuthController(
        InventoryDbContext db,
        IPasswordHasher<AppUser> passwordHasher,
        IConfiguration configuration)
    {
        _db = db;
        _passwordHasher = passwordHasher;
        _configuration = configuration;
    }

    [HttpPost("login")]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<LoginResponse>> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var normalizedEmail = request.Email.Trim().ToUpperInvariant();

        var query = _db.AppUsers
            .Include(u => u.Tenant)
            .Where(u => u.Email.ToUpper() == normalizedEmail);

        if (request.TenantId.HasValue && request.TenantId.Value != Guid.Empty)
        {
            query = query.Where(u => u.TenantId == request.TenantId.Value);
        }
        else if (!string.IsNullOrWhiteSpace(request.BusinessName))
        {
            var normalizedBusiness = request.BusinessName.Trim().ToUpperInvariant();
            query = query.Where(u => u.Tenant.BusinessName.ToUpper() == normalizedBusiness);
        }

        var matchedUsers = await query.ToListAsync(cancellationToken);

        if (matchedUsers.Count > 1)
        {
            return Conflict(new
            {
                message = "Multiple business accounts use this email. Please specify TenantId or BusinessName when logging in."
            });
        }

        var user = matchedUsers.FirstOrDefault();

        if (user is null || !user.IsActive)
        {
            return Unauthorized(new
            {
                message = "Invalid email or password."
            });
        }

        var verificationResult = _passwordHasher.VerifyHashedPassword(
            user,
            user.PasswordHash,
            request.Password);

        if (verificationResult == PasswordVerificationResult.Failed)
        {
            return Unauthorized(new
            {
                message = "Invalid email or password."
            });
        }

        return Ok(CreateJwtToken(user));
    }

    [HttpPost("register-tenant")]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<LoginResponse>> RegisterTenant(
        [FromBody] RegisterTenantRequest request,
        CancellationToken cancellationToken)
    {
        var normalizedBusinessName = request.BusinessName.Trim();
        var normalizedBusinessUpper = normalizedBusinessName.ToUpperInvariant();

        var businessExists = await _db.BusinessTenants
            .AnyAsync(t => t.BusinessName.ToUpper() == normalizedBusinessUpper, cancellationToken);

        if (businessExists)
        {
            return Conflict(new
            {
                message = "A business with this name already exists."
            });
        }

        var normalizedEmail = request.Email.Trim().ToUpperInvariant();

        var tenant = new BusinessTenant
        {
            BusinessName = normalizedBusinessName
        };

        var user = new AppUser
        {
            Tenant = tenant,
            Email = normalizedEmail,
            Role = "Admin",
            IsActive = true
        };

        user.PasswordHash = _passwordHasher.HashPassword(user, request.Password);

        _db.BusinessTenants.Add(tenant);
        _db.AppUsers.Add(user);
        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenant.Id,
            ActorUserId = user.Id,
            ActorEmail = user.Email,
            Action = "TenantRegistered",
            EntityName = "BusinessTenant",
            EntityId = tenant.Id.ToString(),
            Details = $"Registered business {tenant.BusinessName} with initial Admin {user.Email}.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return StatusCode(StatusCodes.Status201Created, CreateJwtToken(user));
    }

    private LoginResponse CreateJwtToken(AppUser user)
    {
        var keyText = _configuration["Jwt:Key"];
        if (string.IsNullOrWhiteSpace(keyText))
        {
            throw new InvalidOperationException(
                "JWT signing key 'Jwt:Key' was not found.");
        }

        var issuer = _configuration["Jwt:Issuer"]
            ?? throw new InvalidOperationException(
                "JWT issuer 'Jwt:Issuer' was not found.");

        var audience = _configuration["Jwt:Audience"]
            ?? throw new InvalidOperationException(
                "JWT audience 'Jwt:Audience' was not found.");

        var expirationMinutes =
            _configuration.GetValue<int?>("Jwt:ExpirationMinutes") ?? 30;

        if (expirationMinutes <= 0)
        {
            throw new InvalidOperationException(
                "JWT expiration must be greater than zero.");
        }

        var key = new SymmetricSecurityKey(
            Convert.FromBase64String(keyText));

        var credentials = new SigningCredentials(
            key,
            SecurityAlgorithms.HmacSha256);

        var now = DateTimeOffset.UtcNow;
        var expiresAt = now.AddMinutes(expirationMinutes);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim("tenant_id", user.TenantId.ToString())
        };

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: credentials);

        var accessToken = new JwtSecurityTokenHandler()
            .WriteToken(token);

        return new LoginResponse
        {
            AccessToken = accessToken,
            ExpiresAtUtc = expiresAt
        };
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        if (!Guid.TryParse(
                User.FindFirstValue(ClaimTypes.NameIdentifier),
                out var userId) ||
            !Guid.TryParse(
                User.FindFirstValue("tenant_id"),
                out var tenantId))
        {
            return Unauthorized(new
            {
                message = "The authenticated user's identity or tenant is invalid."
            });
        }

        var user = await _db.AppUsers.FirstOrDefaultAsync(
            u => u.Id == userId && u.TenantId == tenantId && u.IsActive,
            cancellationToken);

        if (user is null)
        {
            return Unauthorized(new
            {
                message = "User account is not active."
            });
        }

        var verificationResult = _passwordHasher.VerifyHashedPassword(
            user,
            user.PasswordHash,
            request.CurrentPassword);

        if (verificationResult == PasswordVerificationResult.Failed)
        {
            return BadRequest(new
            {
                message = "Current password is incorrect."
            });
        }

        user.PasswordHash = _passwordHasher.HashPassword(user, request.NewPassword);

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = user.Id,
            ActorEmail = user.Email,
            Action = "PasswordChanged",
            EntityName = "AppUser",
            EntityId = user.Id.ToString(),
            Details = $"User {user.Email} changed their password.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "Password changed successfully."
        });
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<IActionResult> GetCurrentUser(CancellationToken cancellationToken)
    {
        var tenantValue = User.FindFirst("tenant_id")?.Value;
        string? businessName = null;

        if (Guid.TryParse(tenantValue, out var tenantId))
        {
            businessName = await _db.BusinessTenants
                .AsNoTracking()
                .Where(t => t.Id == tenantId)
                .Select(t => t.BusinessName)
                .FirstOrDefaultAsync(cancellationToken);
        }

        return Ok(new
        {
            UserId = User.FindFirst(
                ClaimTypes.NameIdentifier)?.Value,

            Email = User.FindFirst(
                ClaimTypes.Email)?.Value,

            Role = User.FindFirst(
                ClaimTypes.Role)?.Value,

            TenantId = tenantValue,

            BusinessName = businessName
        });
    }

    [Authorize(Roles = "Admin")]
    [HttpGet("admin-check")]
    public IActionResult AdminCheck()
    {
        return Ok(new
        {
            Message = "Administrator authorization successful.",
            Role = User.FindFirst(
                ClaimTypes.Role)?.Value
        });
    }
}
