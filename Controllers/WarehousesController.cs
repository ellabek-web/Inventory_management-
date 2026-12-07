using System.Security.Claims;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/warehouses")]
[Authorize]
public sealed class WarehousesController : ControllerBase
{
    private readonly InventoryDbContext _db;

    public WarehousesController(InventoryDbContext db)
    {
        _db = db;
    }

    private bool TryGetTenantId(out Guid tenantId)
    {
        tenantId = Guid.Empty;

        var claim = User.FindFirst("tenant_id");

        return claim is not null &&
               Guid.TryParse(claim.Value, out tenantId);
    }

    private Guid? GetActorUserId()
    {
        return Guid.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier),
            out var userId)
            ? userId
            : null;
    }

    private string GetActorEmail()
    {
        return User.FindFirstValue(ClaimTypes.Email)
               ?? User.Identity?.Name
               ?? "Unknown";
    }

    // GET: /api/warehouses
    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] string? search = null,
        [FromQuery] bool? isActive = null,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var query = _db.Warehouses
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(w =>
                w.Name.Contains(term) ||
                w.Code.Contains(term) ||
                (w.LocationDescription != null && w.LocationDescription.Contains(term)));
        }

        if (isActive.HasValue)
        {
            query = query.Where(w => w.IsActive == isActive.Value);
        }

        var warehouses = await query
            .OrderBy(w => w.Name)
            .Select(w => new
            {
                w.Id,
                w.Name,
                w.Code,
                w.LocationDescription,
                w.IsActive
            })
            .ToListAsync(cancellationToken);

        return Ok(warehouses);
    }

    // GET: /api/warehouses/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var warehouse = await _db.Warehouses
            .AsNoTracking()
            .Where(w => w.Id == id && w.TenantId == tenantId)
            .Select(w => new
            {
                w.Id,
                w.Name,
                w.Code,
                w.LocationDescription,
                w.IsActive
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (warehouse is null)
            return NotFound(new { message = "Warehouse not found." });

        return Ok(warehouse);
    }

    // POST: /api/warehouses
    [Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateWarehouseRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var normalizedCode = request.Code.Trim().ToUpperInvariant();
        var normalizedName = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(normalizedName) ||
            string.IsNullOrWhiteSpace(normalizedCode))
        {
            return BadRequest(new
            {
                message = "Warehouse name and code are required."
            });
        }

        var codeExists = await _db.Warehouses.AnyAsync(
            w => w.TenantId == tenantId &&
                 w.Code == normalizedCode,
            cancellationToken);

        if (codeExists)
        {
            return Conflict(new
            {
                message = "A warehouse with this code already exists in your business."
            });
        }

        var tenantExists = await _db.BusinessTenants
            .AnyAsync(t => t.Id == tenantId, cancellationToken);

        if (!tenantExists)
            return Unauthorized();

        var warehouse = new Warehouse
        {
            TenantId = tenantId,
            Name = normalizedName,
            Code = normalizedCode,
            LocationDescription =
                string.IsNullOrWhiteSpace(request.LocationDescription)
                    ? null
                    : request.LocationDescription.Trim(),
            IsActive = true
        };

        _db.Warehouses.Add(warehouse);

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "WarehouseCreated",
            EntityName = "Warehouse",
            EntityId = warehouse.Id.ToString(),
            Details = $"Warehouse {warehouse.Name} ({warehouse.Code}) created.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(
            nameof(GetById),
            new { id = warehouse.Id },
            new
            {
                warehouse.Id,
                warehouse.Name,
                warehouse.Code,
                warehouse.LocationDescription,
                warehouse.IsActive
            });
    }

    // PUT: /api/warehouses/{id}
    [Authorize(Roles = "Admin")]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(
        Guid id,
        [FromBody] UpdateWarehouseRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var warehouse = await _db.Warehouses.FirstOrDefaultAsync(
            w => w.Id == id && w.TenantId == tenantId,
            cancellationToken);

        if (warehouse is null)
            return NotFound(new { message = "Warehouse not found." });

        var normalizedCode = request.Code.Trim().ToUpperInvariant();
        var normalizedName = request.Name.Trim();

        if (string.IsNullOrWhiteSpace(normalizedName) ||
            string.IsNullOrWhiteSpace(normalizedCode))
        {
            return BadRequest(new
            {
                message = "Warehouse name and code are required."
            });
        }

        var codeExists = await _db.Warehouses.AnyAsync(
            w => w.TenantId == tenantId &&
                 w.Code == normalizedCode &&
                 w.Id != id,
            cancellationToken);

        if (codeExists)
        {
            return Conflict(new
            {
                message = "Another warehouse with this code already exists in your business."
            });
        }

        warehouse.Name = normalizedName;
        warehouse.Code = normalizedCode;
        warehouse.LocationDescription =
            string.IsNullOrWhiteSpace(request.LocationDescription)
                ? null
                : request.LocationDescription.Trim();

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "WarehouseUpdated",
            EntityName = "Warehouse",
            EntityId = warehouse.Id.ToString(),
            Details = $"Warehouse updated to {warehouse.Name} ({warehouse.Code}).",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            warehouse.Id,
            warehouse.Name,
            warehouse.Code,
            warehouse.LocationDescription,
            warehouse.IsActive
        });
    }

    // PATCH: /api/warehouses/{id}/activate
    [Authorize(Roles = "Admin")]
    [HttpPatch("{id:guid}/activate")]
    public async Task<IActionResult> Activate(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var warehouse = await _db.Warehouses.FirstOrDefaultAsync(
            w => w.Id == id && w.TenantId == tenantId,
            cancellationToken);

        if (warehouse is null)
            return NotFound(new { message = "Warehouse not found." });

        if (warehouse.IsActive)
        {
            return Conflict(new
            {
                message = "Warehouse is already active."
            });
        }

        warehouse.IsActive = true;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "WarehouseActivated",
            EntityName = "Warehouse",
            EntityId = warehouse.Id.ToString(),
            Details = $"Warehouse {warehouse.Name} ({warehouse.Code}) activated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "Warehouse activated successfully.",
            warehouse.Id,
            warehouse.Name,
            warehouse.Code,
            warehouse.IsActive
        });
    }

    // PATCH: /api/warehouses/{id}/deactivate
    [Authorize(Roles = "Admin")]
    [HttpPatch("{id:guid}/deactivate")]
    public async Task<IActionResult> Deactivate(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var warehouse = await _db.Warehouses.FirstOrDefaultAsync(
            w => w.Id == id && w.TenantId == tenantId,
            cancellationToken);

        if (warehouse is null)
            return NotFound(new { message = "Warehouse not found." });

        if (!warehouse.IsActive)
        {
            return Conflict(new
            {
                message = "Warehouse is already inactive."
            });
        }

        warehouse.IsActive = false;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "WarehouseDeactivated",
            EntityName = "Warehouse",
            EntityId = warehouse.Id.ToString(),
            Details = $"Warehouse {warehouse.Name} ({warehouse.Code}) deactivated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        return Ok(new
        {
            message = "Warehouse deactivated successfully.",
            warehouse.Id,
            warehouse.Name,
            warehouse.Code,
            warehouse.IsActive
        });
    }
}
