package com.bazaar.game;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Controller
public class GameController {

    private final BoardService boardService;
    private final AppUserRepository users;
    private final SavedGameRepository saves;
    private final RoomService roomService;

    public GameController(BoardService boardService, AppUserRepository users, SavedGameRepository saves,
                          RoomService roomService) {
        this.boardService = boardService;
        this.users = users;
        this.saves = saves;
        this.roomService = roomService;
    }

    @GetMapping("/")
    public String home(Authentication auth, Model model, HttpServletRequest request) {
        if (auth != null) {
            Optional<AppUser> found = users.findByUsername(auth.getName());
            if (found.isEmpty()) {
                // Session is valid but the account is gone (for example the database was reset).
                HttpSession session = request.getSession(false);
                if (session != null) {
                    session.invalidate();
                }
                return "redirect:/login";
            }
            AppUser u = found.get();
            model.addAttribute("username", u.getUsername());
            model.addAttribute("wins", u.getWins());
            model.addAttribute("losses", u.getLosses());
            model.addAttribute("winRate", u.getWinRate());
            model.addAttribute("isAdmin", "ADMIN".equalsIgnoreCase(u.getRole()));
            model.addAttribute("activeRooms", roomService.activeRooms(u.getUsername()));
            model.addAttribute("hasSave", saves.findByUserUsername(u.getUsername()).isPresent());
        }
        return "index";
    }

    private static final List<String> BOT_NAMES = List.of("Neo", "Zara", "Kabir");

    /**
     * /play = new game on one screen (the other players are guests).
     * /play?bots=2&level=hard = play against the computer.
     * /play?resume=true = continue the saved game.
     * Player 1 is always the logged-in user.
     */
    @GetMapping("/play")
    public String play(@RequestParam(name = "names", required = false) List<String> names,
                       @RequestParam(name = "resume", defaultValue = "false") boolean resume,
                       @RequestParam(name = "bots", defaultValue = "0") int bots,
                       @RequestParam(name = "level", defaultValue = "normal") String level,
                       Model model, Authentication auth) {
        String accountName = auth.getName();
        List<String> players = new ArrayList<>();
        List<Integer> botSeats = new ArrayList<>();
        players.add(accountName.length() > 14 ? accountName.substring(0, 14) : accountName);

        int botCount = Math.max(0, Math.min(BOT_NAMES.size(), bots));
        if (botCount > 0) {
            for (int i = 0; i < botCount; i++) {
                botSeats.add(players.size());
                players.add(BOT_NAMES.get(i));
            }
        } else if (names != null) {
            for (String n : names) {
                String clean = n == null ? "" : n.trim();
                if (!clean.isEmpty() && !clean.equals(accountName) && players.size() < 4) {
                    players.add(clean.length() > 14 ? clean.substring(0, 14) : clean);
                }
            }
        }
        while (players.size() < 2) {
            players.add("Player " + (players.size() + 1));
        }
        model.addAttribute("tiles", boardService.tiles());
        model.addAttribute("names", players);
        model.addAttribute("username", accountName);
        model.addAttribute("resume", resume);
        model.addAttribute("bots", botSeats);
        model.addAttribute("level", List.of("easy", "normal", "hard").contains(level) ? level : "normal");
        return "game";
    }
}
