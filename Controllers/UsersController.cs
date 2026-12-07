using System.Security.Claims;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/users")]
[Authorize(Roles = "Admin")]
public sealed class UsersController : ControllerBase
{
    private readonly InventoryDbContext _db;
    private readonly IPasswordHasher<AppUser> _passwordHasher;

    public UsersController(
        InventoryDbContext db,
        IPasswordHasher<AppUser> passwordHasher)
    {
        _db = db;
        _passwordHasher = passwordHasher;
    }

    private bool TryGetTenantAndActor(out Guid tenantId, out Guid actorUserId, out string actorEmail)
    {
        tenantId = Guid.Empty;
        actorUserId = Guid.Empty;
        actorEmail = User.FindFirstValue(ClaimTypes.Email)
                     ?? User.Identity?.Name
                     ?? "Unknown";

        return Guid.TryParse(User.FindFirstValue("tenant_id"), out tenantId) &&
               Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out actorUserId);
    }

    // GET: /api/users
    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] string? search = null,
        [FromQuery] string? role = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantAndActor(out var tenantId, out _, out _))
        {
            return Unauthorized(new
            {
                message = "The authenticated user's tenant is invalid."
            });
        }

        if (page < 1)
            return BadRequest(new { message = "Page must be at least 1." });

        if (pageSize < 1 || pageSize > 100)
            return BadRequest(new { message = "Page size must be between 1 and 100." });

        var query = _db.AppUsers
            .AsNoTracking()
            .Where(u => u.TenantId == tenantId);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToUpperInvariant();
            query = query.Where(u => u.Email.ToUpper().Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(role))
        {
            var normalizedRole = role.Trim();
            if (normalizedRole is not ("Admin" or "Staff"))
            {
                return BadRequest(new { message = "Role filter must be Admin or Staff." });
            }

            query = query.Where(u => u.Role == normalizedRole);
        }

        if (isActive.HasValue)
        {
            query = query.Where(u => u.IsActive == isActive.Value);
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);

        var users = await query
            .OrderBy(u => u.Email)
            .ThenBy(u => u.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new
            {
                u.Id,
                u.TenantId,
                u.Email,
                u.Role,
                u.IsActive,
                u.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            page,
            pageSize,
            totalCount,
            totalPages,
            users
        });
    }

    // GET: /api/users/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantAndActor(out var tenantId, out _, out _))
            return Unauthorized();

        var user = await _db.AppUsers
            .AsNoTracking()
            .Where(u => u.Id == id && u.TenantId == tenantId)
            .Select(u => new
            {
                u.Id,
                u.TenantId,
                u.Email,
                u.Role,
                u.IsActive,
                u.CreatedAtUtc
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null)
            return NotFound(new { message = "User not found." });

        return Ok(user);
    }

    // POST: /api/users/staff
    [HttpPost("staff")]
    public async Task<IActionResult> CreateStaff(
        [FromBody] CreateStaffRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetTenantAndActor(out var tenantId, out var actorUserId, out var actorEmail))
        {
            return Unauthorized(new
            {
                message = "The authenticated user's tenant is invalid."
            });
        }

        var email = request.Email.Trim().ToUpperInvariant();

        var emailExists = await _db.AppUsers.AnyAsync(
            u => u.TenantId == tenantId && u.Email.ToUpper() == email,
            cancellationToken);

        if (emailExists)
        {
            return Conflict(new
            {
                message = "A user with this email already exists in your business."
            });
        }

        var staff = new AppUser
        {
            TenantId = tenantId,
            Email = email,
            Role = "Staff",
            IsActive = true,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };

        staff.PasswordHash = _passwordHasher.HashPassword(
            staff,
            request.Password);

        _db.AppUsers.Add(staff);

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            Action = "StaffCreated",
            EntityName = "AppUser",
            EntityId = staff.Id.ToString(),
            Details = $"Staff account created for {staff.Email}.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return StatusCode(StatusCodes.Status201Created, new
        {
            message = "Staff account created successfully.",
            userId = staff.Id,
            tenantId = staff.TenantId,
            email = staff.Email,
            role = staff.Role,
            isActive = staff.IsActive
        });
    }

    // PATCH: /api/users/{id}/role
    [HttpPatch("{id:guid}/role")]
    public async Task<IActionResult> UpdateRole(
        Guid id,
        [FromBody] UpdateUserRoleRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantAndActor(out var tenantId, out var actorUserId, out var actorEmail))
            return Unauthorized();

        var normalizedRole = request.Role.Trim();
        if (normalizedRole is not ("Admin" or "Staff"))
        {
            return BadRequest(new
            {
                message = "Role must be Admin or Staff."
            });
        }

        var user = await _db.AppUsers.FirstOrDefaultAsync(
            u => u.Id == id && u.TenantId == tenantId,
            cancellationToken);

        if (user is null)
            return NotFound(new { message = "User not found." });

        if (user.Id == actorUserId && normalizedRole != "Admin")
        {
            return BadRequest(new
            {
                message = "Administrators cannot demote their own account."
            });
        }

        var previousRole = user.Role;
        user.Role = normalizedRole;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            Action = "UserRoleUpdated",
            EntityName = "AppUser",
            EntityId = user.Id.ToString(),
            Details = $"Role for {user.Email} changed from {previousRole} to {user.Role}.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "User role updated successfully.",
            userId = user.Id,
            email = user.Email,
            role = user.Role,
            isActive = user.IsActive
        });
    }

    // PATCH: /api/users/{id}/activate
    [HttpPatch("{id:guid}/activate")]
    public async Task<IActionResult> Activate(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantAndActor(out var tenantId, out var actorUserId, out var actorEmail))
            return Unauthorized();

        var user = await _db.AppUsers.FirstOrDefaultAsync(
            u => u.Id == id && u.TenantId == tenantId,
            cancellationToken);

        if (user is null)
            return NotFound(new { message = "User not found." });

        if (user.IsActive)
            return Conflict(new { message = "User is already active." });

        user.IsActive = true;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            Action = "UserActivated",
            EntityName = "AppUser",
            EntityId = user.Id.ToString(),
            Details = $"User account {user.Email} activated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "User activated successfully.",
            userId = user.Id,
            email = user.Email,
            isActive = user.IsActive
        });
    }

    // PATCH: /api/users/{id}/deactivate
    [HttpPatch("{id:guid}/deactivate")]
    public async Task<IActionResult> Deactivate(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantAndActor(out var tenantId, out var actorUserId, out var actorEmail))
            return Unauthorized();

        if (id == actorUserId)
        {
            return BadRequest(new
            {
                message = "You cannot deactivate your own account."
            });
        }

        var user = await _db.AppUsers.FirstOrDefaultAsync(
            u => u.Id == id && u.TenantId == tenantId,
            cancellationToken);

        if (user is null)
            return NotFound(new { message = "User not found." });

        if (!user.IsActive)
            return Conflict(new { message = "User is already inactive." });

        user.IsActive = false;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            Action = "UserDeactivated",
            EntityName = "AppUser",
            EntityId = user.Id.ToString(),
            Details = $"User account {user.Email} deactivated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "User deactivated successfully.",
            userId = user.Id,
            email = user.Email,
            isActive = user.IsActive
        });
    }

    // POST: /api/users/{id}/reset-password
    [HttpPost("{id:guid}/reset-password")]
    public async Task<IActionResult> ResetPassword(
        Guid id,
        [FromBody] ResetUserPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantAndActor(out var tenantId, out var actorUserId, out var actorEmail))
            return Unauthorized();

        var user = await _db.AppUsers.FirstOrDefaultAsync(
            u => u.Id == id && u.TenantId == tenantId,
            cancellationToken);

        if (user is null)
            return NotFound(new { message = "User not found." });

        user.PasswordHash = _passwordHasher.HashPassword(user, request.NewPassword);

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = actorUserId,
            ActorEmail = actorEmail,
            Action = "UserPasswordReset",
            EntityName = "AppUser",
            EntityId = user.Id.ToString(),
            Details = $"Password reset by administrator for {user.Email}.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "User password reset successfully.",
            userId = user.Id,
            email = user.Email
        });
    }
}
