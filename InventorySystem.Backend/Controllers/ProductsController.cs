using System.Security.Claims;
using InventorySystem.Backend.Data;
using InventorySystem.Backend.DTOs;
using InventorySystem.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace InventorySystem.Backend.Controllers;

[ApiController]
[Route("api/products")]
[Authorize]
public sealed class ProductsController : ControllerBase
{
    private readonly InventoryDbContext _db;

    public ProductsController(InventoryDbContext db)
    {
        _db = db;
    }

    private bool TryGetTenantId(out Guid tenantId)
    {
        return Guid.TryParse(
            User.FindFirst("tenant_id")?.Value,
            out tenantId);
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

    private static bool IsUniqueConstraintViolation(
        DbUpdateException exception)
    {
        for (Exception? current = exception;
            current is not null;
            current = current.InnerException)
        {
            if (current is SqlException sqlException &&
                (sqlException.Number == 2601 ||
                sqlException.Number == 2627))
            {
                return true;
            }
        }

        return false;
    }

    // GET: /api/products
    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? search = null,
        [FromQuery] bool? isActive = null,
        [FromQuery] string? unitOfMeasure = null)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        // Validate pagination
        if (page < 1)
        {
            return BadRequest(new
            {
                message = "Page must be at least 1."
            });
        }

        if (pageSize < 1 || pageSize > 100)
        {
            return BadRequest(new
            {
                message = "Page size must be between 1 and 100."
            });
        }

        // Start with products belonging to the current tenant
        var query = _db.Products
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId);

        // Search by product name, SKU, or barcode
        if (!string.IsNullOrWhiteSpace(search))
        {
            var searchTerm = search.Trim();

            query = query.Where(p =>
                p.Name.Contains(searchTerm) ||
                p.Sku.Contains(searchTerm) ||
                (p.Barcode != null && p.Barcode.Contains(searchTerm)));
        }

        // Filter by active/inactive status
        if (isActive.HasValue)
        {
            query = query.Where(p => p.IsActive == isActive.Value);
        }

        // Filter by unit of measure
        if (!string.IsNullOrWhiteSpace(unitOfMeasure))
        {
            var unit = unitOfMeasure.Trim();

            query = query.Where(p =>
                p.UnitOfMeasure == unit);
        }

        // Count matching products before pagination
        var totalCount = await query.CountAsync();

        var totalPages = (int)Math.Ceiling(
            totalCount / (double)pageSize);

        // Calculate pagination offset safely.
        var skip = (int)Math.Min(
            ((long)page - 1) * pageSize,
            int.MaxValue);

        // Retrieve the requested page
        var products = await query
            .OrderBy(p => p.Name)
            .ThenBy(p => p.Id)
            .Skip(skip)
            .Take(pageSize)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Sku,
                p.Barcode,
                p.UnitOfMeasure,
                p.UnitCost,
                p.SellingPrice,
                p.ReorderLevel,
                p.IsActive,
                p.CreatedAtUtc
            })
            .ToListAsync();

        return Ok(new
        {
            page,
            pageSize,
            totalCount,
            totalPages,
            products
        });
    }

    // GET: /api/products/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var product = await _db.Products
            .AsNoTracking()
            .Where(p => p.Id == id && p.TenantId == tenantId)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Sku,
                p.Barcode,
                p.UnitOfMeasure,
                p.UnitCost,
                p.SellingPrice,
                p.ReorderLevel,
                p.IsActive,
                p.CreatedAtUtc
            })
            .FirstOrDefaultAsync();

        if (product is null)
            return NotFound();

        return Ok(product);
    }

    // POST: /api/products
    [Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateProductRequest request)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var tenantExists = await _db.BusinessTenants
            .AnyAsync(t => t.Id == tenantId);

        if (!tenantExists)
            return Unauthorized();

        // Normalize the SKU before checking for duplicates.
        var normalizedSku = request.Sku.Trim();

        var skuExists = await _db.Products.AnyAsync(
            p => p.TenantId == tenantId &&
                p.Sku == normalizedSku);

        if (skuExists)
        {
            return Conflict(new
            {
                message = "A product with this SKU already exists in your business."
            });
        }

        var normalizedBarcode = string.IsNullOrWhiteSpace(request.Barcode)
            ? null
            : request.Barcode.Trim();

        if (normalizedBarcode is not null)
        {
            var barcodeExists = await _db.Products.AnyAsync(
                p => p.TenantId == tenantId &&
                    p.Barcode == normalizedBarcode);

            if (barcodeExists)
            {
                return Conflict(new
                {
                    message = "A product with this barcode already exists in your business."
                });
            }
        }

        var product = new Product
        {
            TenantId = tenantId,
            Name = request.Name.Trim(),
            Sku = normalizedSku,
            Barcode = normalizedBarcode,
            UnitOfMeasure = request.UnitOfMeasure.Trim(),
            UnitCost = request.UnitCost,
            SellingPrice = request.SellingPrice,
            ReorderLevel = request.ReorderLevel,
            IsActive = true
        };

        _db.Products.Add(product);

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "ProductCreated",
            EntityName = "Product",
            EntityId = product.Id.ToString(),
            Details = $"Product {product.Name} (SKU: {product.Sku}) created.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException ex)
            when (IsUniqueConstraintViolation(ex))
        {
            return Conflict(new
            {
                message = "A product with this SKU or barcode already exists in your business."
            });
        }

        return CreatedAtAction(
            nameof(GetById),
            new { id = product.Id },
            new
            {
                product.Id,
                product.Name,
                product.Sku,
                product.Barcode,
                product.UnitOfMeasure,
                product.UnitCost,
                product.SellingPrice,
                product.ReorderLevel,
                product.IsActive,
                product.CreatedAtUtc
            });
    }

    // PUT: /api/products/{id}
    [Authorize(Roles = "Admin")]
    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(
        Guid id,
        [FromBody] UpdateProductRequest request)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var product = await _db.Products.FirstOrDefaultAsync(
            p => p.Id == id && p.TenantId == tenantId);

        if (product is null)
            return NotFound();

        var normalizedSku = request.Sku.Trim();

        var skuExists = await _db.Products.AnyAsync(
            p => p.TenantId == tenantId &&
                 p.Sku == normalizedSku &&
                 p.Id != id);

        if (skuExists)
        {
            return Conflict(new
            {
                message = "Another product with this SKU already exists in your business."
            });
        }

        var normalizedBarcode = string.IsNullOrWhiteSpace(request.Barcode)
            ? null
            : request.Barcode.Trim();

        if (normalizedBarcode is not null)
        {
            var barcodeExists = await _db.Products.AnyAsync(
                p => p.TenantId == tenantId &&
                     p.Barcode == normalizedBarcode &&
                     p.Id != id);

            if (barcodeExists)
            {
                return Conflict(new
                {
                    message = "Another product with this barcode already exists in your business."
                });
            }
        }

        product.Name = request.Name.Trim();
        product.Sku = normalizedSku;
        product.Barcode = normalizedBarcode;
        product.UnitOfMeasure = request.UnitOfMeasure.Trim();
        product.UnitCost = request.UnitCost;
        product.SellingPrice = request.SellingPrice;
        product.ReorderLevel = request.ReorderLevel;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "ProductUpdated",
            EntityName = "Product",
            EntityId = product.Id.ToString(),
            Details = $"Product {product.Name} (SKU: {product.Sku}) updated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException ex)
            when (IsUniqueConstraintViolation(ex))
        {
            return Conflict(new
            {
                message = "Another product with this SKU or barcode already exists in your business."
            });
        }

        return Ok(new
        {
            product.Id,
            product.Name,
            product.Sku,
            product.Barcode,
            product.UnitOfMeasure,
            product.UnitCost,
            product.SellingPrice,
            product.IsActive,
            product.CreatedAtUtc
        });
    }

    // PATCH: /api/products/{id}/activate
    [Authorize(Roles = "Admin")]
    [HttpPatch("{id:guid}/activate")]
    public async Task<IActionResult> Activate(Guid id)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var product = await _db.Products.FirstOrDefaultAsync(
            p => p.Id == id && p.TenantId == tenantId);

        if (product is null)
            return NotFound();

        if (product.IsActive)
        {
            return Conflict(new
            {
                message = "Product is already active."
            });
        }

        product.IsActive = true;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "ProductActivated",
            EntityName = "Product",
            EntityId = product.Id.ToString(),
            Details = $"Product {product.Name} (SKU: {product.Sku}) activated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = "Product activated successfully.",
            product.Id,
            product.Name,
            product.IsActive
        });
    }

    // PATCH: /api/products/{id}/deactivate
    [Authorize(Roles = "Admin")]
    [HttpPatch("{id:guid}/deactivate")]
    public async Task<IActionResult> Deactivate(Guid id)
    {
        if (!TryGetTenantId(out var tenantId))
            return Unauthorized();

        var product = await _db.Products.FirstOrDefaultAsync(
            p => p.Id == id && p.TenantId == tenantId);

        if (product is null)
            return NotFound();

        if (!product.IsActive)
        {
            return Conflict(new
            {
                message = "Product is already inactive."
            });
        }

        product.IsActive = false;

        _db.AuditEntries.Add(new AuditEntry
        {
            TenantId = tenantId,
            ActorUserId = GetActorUserId(),
            ActorEmail = GetActorEmail(),
            Action = "ProductDeactivated",
            EntityName = "Product",
            EntityId = product.Id.ToString(),
            Details = $"Product {product.Name} (SKU: {product.Sku}) deactivated.",
            CreatedAtUtc = DateTimeOffset.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = "Product deactivated successfully.",
            product.Id,
            product.Name,
            product.IsActive
        });
    }
}
