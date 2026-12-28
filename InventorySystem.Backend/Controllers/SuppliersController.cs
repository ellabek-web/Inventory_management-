using System.Security.Claims;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/suppliers")]
[Authorize]
public sealed class SuppliersController(InventoryDbContext db) : ControllerBase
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

        var query = db.Suppliers.AsNoTracking().Where(s => s.TenantId == tenantId);
        if (isActive.HasValue) query = query.Where(s => s.IsActive == isActive.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(s =>
                s.Name.Contains(term) ||
                (s.Phone != null && s.Phone.Contains(term)) ||
                (s.Email != null && s.Email.Contains(term)));
        }

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(s => s.Name)
            .ThenBy(s => s.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new { s.Id, s.Name, s.Phone, s.Email, s.Address, s.IsActive, s.CreatedAtUtc })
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
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Create([FromBody] UpsertContactRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetTenantId(out var tenantId)) return Unauthorized();

        var supplier = new Supplier
        {
            TenantId = tenantId,
            Name = request.Name.Trim(),
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
            IsActive = true
        };

        db.Suppliers.Add(supplier);
        db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "SupplierCreated",
            EntityName = "Supplier",
            EntityId = supplier.Id.ToString(),
            Details = $"Supplier {supplier.Name} created.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { supplier.Id, supplier.Name, supplier.Phone, supplier.Email, supplier.Address, supplier.IsActive, supplier.CreatedAtUtc });
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpsertContactRequest request, CancellationToken cancellationToken)
    {
        if (!TryGetTenantId(out var tenantId)) return Unauthorized();

        var supplier = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == id && s.TenantId == tenantId, cancellationToken);
        if (supplier is null) return NotFound();

        supplier.Name = request.Name.Trim();
        supplier.Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();
        supplier.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        supplier.Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();

        db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "SupplierUpdated",
            EntityName = "Supplier",
            EntityId = supplier.Id.ToString(),
            Details = $"Supplier {supplier.Name} updated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { supplier.Id, supplier.Name, supplier.Phone, supplier.Email, supplier.Address, supplier.IsActive, supplier.CreatedAtUtc });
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

        var supplier = await db.Suppliers.FirstOrDefaultAsync(s => s.Id == id && s.TenantId == tenantId, cancellationToken);
        if (supplier is null) return NotFound();

        supplier.IsActive = active;
        db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = active ? "SupplierActivated" : "SupplierDeactivated",
            EntityName = "Supplier",
            EntityId = supplier.Id.ToString(),
            Details = $"Supplier {supplier.Name} {(active ? "activated" : "deactivated")}.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { supplier.Id, supplier.IsActive });
    }
}
