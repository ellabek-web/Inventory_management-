using System.ComponentModel.DataAnnotations;

namespace InventorySystem.Backend.DTOs;

public sealed class UpdateSaleRequest
{
    [Required]
    public Guid WarehouseId { get; set; }

    [Required]
    [StringLength(100, MinimumLength = 1)]
    public string Reference { get; set; } = string.Empty;

    [StringLength(200)]
    public string? CustomerName { get; set; }

    [StringLength(30)]
    public string? CustomerPhone { get; set; }

    [Required]
    [MinLength(1)]
    public List<CreateSaleItemRequest> Items { get; set; } = new();
}
