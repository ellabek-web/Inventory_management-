using System.ComponentModel.DataAnnotations;

namespace InventorySystem.Backend.DTOs;

public sealed class UpdateUserRoleRequest
{
    [Required]
    [StringLength(50)]
    public string Role { get; set; } = string.Empty;
}
