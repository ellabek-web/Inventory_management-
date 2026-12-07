using System.ComponentModel.DataAnnotations;
using InventorySystem.Backend.Validation;

namespace InventorySystem.Backend.DTOs;

public sealed class UpdatePurchaseRequest
{
    [Required]
    [StringLength(100, MinimumLength = 1)]
    public string Reference { get; set; } = string.Empty;

    [Required]
    [StringLength(200, MinimumLength = 1)]
    public string SupplierName { get; set; } = string.Empty;

    [Required]
    [MinLength(1)]
    public List<CreatePurchaseItemRequest> Items { get; set; } = [];
}
