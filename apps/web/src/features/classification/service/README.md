# Lokalne demo klasyfikacji

Wyłącznie na zaufanym komputerze operatora ustaw DATAGUARD_LOCAL_AI=1,
OPENAI_API_KEY i OPENAI_MODEL. Uruchom serwer deweloperski poleceniem
`pnpm --filter @dataguard/web exec next dev --hostname 127.0.0.1`.
Nie wystawiaj portu w sieci ani przez tunel. Kontrola żądania same-origin
nie zastępuje uwierzytelniania. W produkcji i CI wywołanie jest wyłączone.
POST nie przyjmuje treści. Po potwierdzeniu w UI klient wysyła nagłówek
X-DataGuard-Confirm o wartości classify. GET nie uruchamia modelu.
Wyniki są ulotne, magazyn przechowuje do 20 analiz.
