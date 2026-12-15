$body = '{"userId":"cmxo6827k00021x9hdl16wpay"}'
$r = Invoke-WebRequest -Uri 'http://localhost:3000/api/dev-login' -Method Post -Body $body -ContentType 'application/json' -UseBasicParsing
$r.StatusCode
$r.Content