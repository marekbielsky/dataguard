# Decyzje demo

GET /api/reviews/{requestId}?actorId=U-02 zwraca m.in.
`{"ok":true,"role":"OWNER","actions":["APPROVE","REJECT"],"blockers":[]}`
oraz actors i state z revision, remaining i history.
POST na tej samej ścieżce bez parametrów przyjmuje
`{"actorId":"U-02","expectedRevision":0,"action":"APPROVE","reason":"Sprawdzono cel"}`.
Odpowiedź ma ten sam format co GET. Po HTTP 409 odczytaj aktualny stan.
CHECKS_PENDING w sprincie 5 wstrzymuje ostatnią zgodę.
Konta demonstracyjne nie są mechanizmem uwierzytelniania.
