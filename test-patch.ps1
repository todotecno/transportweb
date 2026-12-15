$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$r = Invoke-WebRequest -Uri 'http://localhost:3000/api/dev-login' -Method Post -Body '{"userId":"cmxo6827k00021x9hdl16wpay"}' -ContentType 'application/json' -WebSession $s
"Login status: " + $r.StatusCode

# Test PATCH accept ticket #3
$r2 = Invoke-WebRequest -Uri 'http://localhost:3000/api/tickets/3' -Method Patch -Body '{"estado":"ACEPTADO"}' -ContentType 'application/json' -WebSession $s
"PATCH ACEPTADO ticket 3 status: " + $r2.StatusCode
$r2.Content

# Test PATCH reject ticket #2 with motivo
$r3 = Invoke-WebRequest -Uri 'http://localhost:3000/api/tickets/2' -Method Patch -Body '{"estado":"DENEGADO","motivoRechazo":"No hay disponibilidad"}' -ContentType 'application/json' -WebSession $s
"PATCH DENEGADO ticket 2 status: " + $r3.StatusCode
$r3.Content

# Verify dashboard after changes
$r4 = Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/aprobador' -WebSession $s -UseBasicParsing
$r4.Content | Select-String -Pattern 'Revisi|Ticket #|Aceptar|Rechazar|No hay tickets' -Context 1,1