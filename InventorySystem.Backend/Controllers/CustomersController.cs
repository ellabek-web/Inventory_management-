using System.Security.Claims;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/customers")]
[Authorize]
public sealed class CustomersController(InventoryDbContext db) : ControllerBase
{
    private bool TryGetTenantId(out Guid tenantId)
        => Guid.TryParse(User.FindFirstValue("tenant_id"), out tenantId);

    private Guid? GetActorUserId()
        => Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    private string GetActorEmail()
        => User.FindFirstValue(ClaimTypes.Email) ?? User.Identity?.Name ?? "unknown";

    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] string? search,
        [FromQuery] bool? isActive,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId)) return Unauthorized();
        if (page < 1) return BadRequest(new { message = "Page must be at least 1." });
        if (pageSize < 1 || pageSize > 100) return BadRequest(new { message = "Page size must be between 1 and 100." });

        var query = db.Customers.AsNoTracking().Where(c => c.TenantId == tenantId);
        if (isActive.HasValue) query = query.Where(c => c.IsActive == isActive.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(c =>
                c.Name.Contains(term) ||
                (c.Phone != null && c.Phone.Contains(term)) ||
                (c.Email != null && c.Email.Contains(term)));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(c => c.Name)
            .ThenBy(c => c.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new { c.Id, c.Name, c.Phone, c.Email, c.Address, c.IsActive, c.CreatedAtUtc })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize),
            items
        });
    }

    [HttpPost]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> Create([FromBody] UpsertContactRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetTenantId(out var tenantId)) return Unauthorized();

        var customer = new Customer
        {
            TenantId = tenantId,
            Name = request.Name.Trim(),
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
            IsActive = true
        };

        db.Customers.Add(customer);
        db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "CustomerCreated",
            EntityName = "Customer",
            EntityId = customer.Id.ToString(),
            Details = $"Customer {customer.Name} created.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { customer.Id, customer.Name, customer.Phone, customer.Email, customer.Address, customer.IsActive, customer.CreatedAtUtc });
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Admin,Staff")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpsertContactRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetTenantId(out var tenantId)) return Unauthorized();

        var customer = await db.Customers.FirstOrDefaultAsync(c => c.Id == id && c.TenantId == tenantId, cancellationToken);
        if (customer is null) return NotFound();

        customer.Name = request.Name.Trim();
        customer.Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();
        customer.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        customer.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();

        db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "CustomerUpdated",
            EntityName = "Customer",
            EntityId = customer.Id.ToString(),
            Details = $"Customer {customer.Name} updated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { customer.Id, customer.Name, customer.Phone, customer.Email, customer.Address, customer.IsActive, customer.CreatedAtUtc });
    }

    [HttpPatch("{id:guid}/activate")]
    [Authorize(Roles = "Admin")]
    public Task<IActionResult> Activate(Guid id, CancellationToken cancellationToken)
        => SetActive(id, true, cancellationToken);

    [HttpPatch("{id:guid}/deactivate")]
    [Authorize(Roles = "Admin")]
    public Task<IActionResult> Deactivate(Guid id, CancellationToken cancellationToken)
        => SetActive(id, false, cancellationToken);

    private async Task<IActionResult> SetActive(Guid id, bool active, CancellationToken cancellationToken)
    {
        if (!TryGetTenantId(out var tenantId)) return Unauthorized();

        var customer = await db.Customers.FirstOrDefaultAsync(c => c.Id == id && c.TenantId == tenantId, cancellationToken);
        if (customer is null) return NotFound();

        customer.IsActive = active;
        db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = active ? "CustomerActivated" : "CustomerDeactivated",
            EntityName = "Customer",
            EntityId = customer.Id.ToString(),
            Details = $"Customer {customer.Name} {(active ? "activated" : "deactivated")}.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { customer.Id, customer.IsActive });
    }
}
