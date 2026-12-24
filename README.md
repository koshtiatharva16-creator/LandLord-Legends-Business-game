# Landlord Legends — Account, Save & Stats Update

## Requirements
- Java 17+
- Maven
- MySQL 8+

## 1. Create the database
Run `mysql-schema.sql` in MySQL Workbench or the MySQL command line. The app uses Spring Data JPA with `ddl-auto=update` to create/update its tables.

## 2. Configure database credentials
Defaults are in `src/main/resources/application.properties` (user `root`, **blank password**, database `business_game`).
If your MySQL root user has a password, the app will not start until you set it. Use environment variables:

```powershell
$env:DB_PASSWORD="your_mysql_password"
mvn spring-boot:run
```

(`DB_URL` and `DB_USERNAME` can be set the same way.)

## 3. Run
```bash
mvn spring-boot:run
```
Open http://localhost:8080, create an account, and log in.

## Included features
- Sign up and login using Spring Security.
- Passwords stored as BCrypt hashes (not plain text).
- Logged-in username is automatically Player 1.
- Game state is saved against the logged-in account and restored when the player returns.
- Win/loss statistics are stored per account and displayed on My Stats.
- Each account has one saved in-progress game slot.

## Notes
- Existing game rules and board are retained.
- The game itself still runs in the browser; the server stores its serialized state.
- Maven was not available in the file-processing environment, so a Maven build could not be run here. Please run `mvn -DskipTests package` locally to verify against your installed Java/Maven environment.

## What was fixed in this version
- **Login did nothing / "Invalid username or password"**: Spring Security had no `UserDetailsService`, so it never looked users up in MySQL. Added `AppUserDetailsService`.
- **CSRF**: protection is now on for everything. `game.js` sends the CSRF token with save/finish requests (before, `/api/**` was exempt).
- **Game page layout**: the "Player 1 / saving" line was a stray grid item that pushed the board out of place. It is now a top bar.
- **New game vs continue**: a saved game was always restored, even when you pressed "Start game". Now "Continue saved game" resumes and "Start new game" starts fresh.
- **Saving**: no longer saves in the middle of a move (a refresh could skip rent), and stops saving once the game has ended.
- **Deleted account**: if your database is reset while you are still logged in, you are sent to the login page instead of an error page.
- New futuristic look, win rate and stats page.

## Online rooms (room code)
1. Log in, then on the home page press **Create a room**. You get a 5-letter code, for example `K7QXM`.
2. Friends log in on their own phone or laptop, type the code under **Join** (or open the invite link `/room/K7QXM`).
3. Up to 4 players can join. The host presses **Start game** (needs at least 2 players).
4. Players take turns on their own devices. Only the player whose turn it is can press buttons. Everyone else watches the board, dice and game log update live.
5. If someone closes the tab, they can come back from **Home > Rejoin**. The game is stored on the server, so nothing is lost.
6. When the game ends, every player's won/lost count is updated.

Everyone must be able to open the same website address. On one Wi-Fi network, run the game on one PC and have friends open `http://<that PC's IP address>:8080`. To play over the internet you need to host the app on a server (or use a tunnel such as ngrok).

How it works: the browser of the player whose turn it is runs the rules and sends the new game state to `/api/room/{code}/state`. The server checks that the sender really is the player whose turn it is, stores the state in MySQL and the other browsers fetch it once a second. If a player quits for good in the middle of their turn, the game waits for them. (Starting a new room is the simple way out.)

New files: `GameRoom`, `RoomStatus`, `RoomRepository`, `RoomService`, `RoomController`, `RoomApiController`, `templates/room.html`, `static/js/room.js`.

## Play against the computer
- On the home page choose **Play against the computer**: pick 1 to 3 computer opponents (Neo, Zara, Kabir) and a difficulty.
- **Easy**: buys properties at random, never builds houses. **Normal**: keeps some cash safe, builds houses, borrows only to finish a colour set. **Hard**: spends more freely, borrows to buy and build, repays the bank when it can.
- Computers also pay debts by borrowing, selling houses and selling properties before they go bankrupt.
- Your buttons are locked while a computer plays. Its moves show in the game log.
- Games vs the computer are autosaved and count in your win/loss stats.
- Because there is no trading, colour sets can end up split between players and the game can run long. Use **End game (richest wins)** (one-screen and computer games) to finish early. The sidebar shows each player's net worth (cash + properties + houses - loan).
