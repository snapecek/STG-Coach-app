# Trenomi – serverově uzavřená beta

**Větev:** `gambit/trenomi-closed-beta`. Změna nepřiděluje žádné klubové role, nemění stávající členy, účty, hesla ani historii. Pro skutečné uzavření registrace je nutná konfigurace Auth, samotné nasazení webu nestačí.

## Změna průchodu

- Přímá pozvánka existujícího člena a e-mailová pozvánka zájemce od trenéra zůstávají beze změny (`invite-member`).
- Sdílený odkaz i registrační e-mailová pozvánka použijí nový formulář: pouze e-mail → server ověří pozvánku → Auth admin vystaví ověřovací e-mail → nové heslo až po potvrzení → přihláška → schválení trenérem.
- Již existující účet může použít běžné přihlášení nebo stejný formulář, který v případě existujícího účtu použije OTP bez vytváření uživatele. Odeslání není důkaz doručení.
- Server přijímá pouze hashově ověřený platný token (u e-mailové pozvánky vázaný na adresu), klub nesmí být archivován. Klient nemůže volat rezervační RPC přímo. Pro veřejný endpoint CORS není autentizace; oprávněním je platná pozvánka. Meze pokusů: 20/hod/pozvánka, 3/24 h/e-mail, 200/hod/celkem. Úložiště obsahuje pouze hashe, nikoli původní adresy/tokeny; záznamy starší 24 h se mažou při další platné žádosti. Před produkčním provozem prověřit plán pravidelného úklidu a případnou úpravu limitů dle reálného počtu členů. Hashe e-mailů zůstávají citlivými údaji.
- Stav pozvánky se kontroluje v době rezervace, členství se při přihlášce ověří znovu podle stávajících RPC. Odvolání během odeslání nemusí zabránit doručení již přijatého e-mailu nebo vzniku Auth účtu, ale nesmí umožnit přijetí odvolané pozvánky.

## Předprodukční postup (samostatný Supabase projekt, výhradně fiktivní data)

1. Ověřit aktuální Auth nastavení, SMTP, APP_URL a migrace 001–056; neprovádět opakované migrace. Ověřit, že `057` nekoliduje s pozdější migrací.
2. Aplikovat pouze novou migraci `202612210057_closed_beta_invite_email.sql` na připravenou testovací databázi.
3. Nasadit serverovou funkci `request-beta-invite` z této větve, s konfigurací `verify_jwt=false`; standardní serverové proměnné a pevný `APP_URL` (pouze správná HTTPS veřejná adresa). Funkce je veřejná pouze pro žádost s platnou pozvánkou; žádný service role klíč nesmí být v klientu.
4. Zkontrolovat ověřovací šablony Invite, Magic Link, Recovery a přesměrování na správnou adresu, potvrzení e-mailu ponechat zapnuté. Ověřit odesílání prostřednictvím testovací SMTP služby/Resend na schválenou vlastní adresu. Nepřepisovat klíče a nezveřejňovat údaje v logu.
5. V testovacím projektu vypnout **Allow new users to sign up**. Nevypínat e-mailového poskytovatele; ověřit, že serverová admin pozvánka a OTP bez vytváření účtu nadále fungují. Vypnout anonymní přihlašování, pokud je zapnuté. Zkontrolovat ostatní poskytovatele přihlášení a případné existující Auth hooky.
6. Nasadit testovací frontend z této větve s konfigurací testovacího projektu. Ověřit: přihlášení existujícího člena, nový účet z e-mailové pozvánky, nový účet ze sdíleného odkazu, otevření odkazu v dalším prohlížeči, nastavení hesla, žádost o členství, čekání bez přístupu ke klubovým datům, schválení, správné klubové členství, obnovu hesla, vypršení/odvolání pozvánky a nesprávný e-mail. Přímý Auth signUp bez pozvánky musí být odmítnut. Testovat fiktivní dvě klubové identity a ověřit meziklubovou izolaci. Zkontrolovat mobilní a desktopový průchod.
7. Spustit `npm run test:beta-invite` (Node 22.18+ nebo 24), `npm test`, `npm run build`, `npm run test:database` a simulace `STG_SHARE_INVITES_ONLY=1 npm run test:member-ui`, `STG_APPLICATIONS_ONLY=1 npm run test:member-ui`, `STG_BETA_WELCOME_ONLY=1 npm run test:member-ui`. Test lokální SQL není důkaz živého Auth/doručení.

## Nasazení – až po schválení vlastníkem a úspěchu předprodukčního ověření

Zaznamenat existující nastavení, zálohu a verze. Nasadit databázovou migraci a Edge Function, zkontrolovat dostupnost, nasadit frontend, bez zbytečného odkladu vypnout veřejný signup a znovu projít pilotní scénáře s vlastními testovacími adresami. Po aktivaci ověřit, že přímý veřejný signup není dostupný; žádné skutečné členy nezvat jako test. Před přepnutím změnit nebo zneaktivnit neaktuální obrázkové návody registrace (nový průchod bez hesla před potvrzením). Pokud test neprojde, nezveřejňovat a vrátit frontend a funkci podle předchozího záznamu; stav Auth řídit bezpečně tak, aby bez rozhodnutí vlastníka nebyly znovu otevřeny veřejné registrace. Aditivní tabulku není nutné při rollbacku odstraňovat. Dříve založené účty nemažte ani neblokujte automaticky.
