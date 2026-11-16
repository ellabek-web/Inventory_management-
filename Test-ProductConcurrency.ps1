Add-Type -AssemblyName System.Net.Http
$baseUrl = "http://localhost:5080/api/products"

# Generate a unique test SKU
$testId = [Guid]::NewGuid().ToString("N").Substring(0, 8).ToUpper()
$testSku = "RACE-TEST-$testId"

Write-Host "Test SKU: $testSku"

# Read token securely
$secureToken = Read-Host "Enter Admin JWT" -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)

try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $secureToken.Dispose()
}

$payload = @{
    name = "Concurrent Insert Test $testId"
    sku = $testSku
    barcode = $testSku
    unitOfMeasure = "Piece"
    unitCost = 100
    sellingPrice = 150
} | ConvertTo-Json -Compress

$client = [System.Net.Http.HttpClient]::new()
$client.Timeout = [TimeSpan]::FromSeconds(30)
$client.DefaultRequestHeaders.Authorization =
    [System.Net.Http.Headers.AuthenticationHeaderValue]::new("Bearer", $token)

$token = $null

try {
    $content1 = [System.Net.Http.StringContent]::new(
        $payload, [System.Text.Encoding]::UTF8, "application/json"
    )

    $content2 = [System.Net.Http.StringContent]::new(
        $payload, [System.Text.Encoding]::UTF8, "application/json"
    )

    $request1 = [System.Net.Http.HttpRequestMessage]::new(
        [System.Net.Http.HttpMethod]::Post, $baseUrl
    )
    $request1.Content = $content1

    $request2 = [System.Net.Http.HttpRequestMessage]::new(
        [System.Net.Http.HttpMethod]::Post, $baseUrl
    )
    $request2.Content = $content2

    Write-Host "`nSending simultaneous requests..."

    $task1 = $client.SendAsync($request1)
    $task2 = $client.SendAsync($request2)

    [System.Threading.Tasks.Task]::WaitAll(
        [System.Threading.Tasks.Task[]]@($task1, $task2)
    )

    $response1 = $task1.Result
    $response2 = $task2.Result

    $body1 = $response1.Content.ReadAsStringAsync().Result
    $body2 = $response2.Content.ReadAsStringAsync().Result

    Write-Host "`nRESULT 1: HTTP $([int]$response1.StatusCode)"
    Write-Host $body1

    Write-Host "`nRESULT 2: HTTP $([int]$response2.StatusCode)"
    Write-Host $body2

    Write-Host "`nTEST SKU: $testSku"

    if (
        ([int]$response1.StatusCode -eq 201 -and [int]$response2.StatusCode -eq 409) -or
        ([int]$response1.StatusCode -eq 409 -and [int]$response2.StatusCode -eq 201)
    ) {
        Write-Host "`nPASS: One created, one conflict." -ForegroundColor Green
    }
    else {
        Write-Host "`nUnexpected result. Review responses." -ForegroundColor Yellow
    }

    $response1.Dispose()
    $response2.Dispose()
    $request1.Dispose()
    $request2.Dispose()
}
finally {
    $client.Dispose()
}
