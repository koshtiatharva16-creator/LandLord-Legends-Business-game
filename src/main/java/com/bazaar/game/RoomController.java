package com.bazaar.game;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.security.Principal;
import java.util.Map;
import java.util.Optional;

/** Pages for online rooms: create, join, lobby and the game itself. */
@Controller
public class RoomController {

    private final RoomService rooms;
    private final BoardService boardService;

    public RoomController(RoomService rooms, BoardService boardService) {
        this.rooms = rooms;
        this.boardService = boardService;
    }

    @PostMapping("/room/create")
    public String create(Principal principal) {
        GameRoom r = rooms.create(principal.getName());
        return "redirect:/room/" + r.getCode();
    }

    @PostMapping("/room/join")
    public String join(@RequestParam String code, Principal principal, RedirectAttributes redirect) {
        String clean = RoomService.clean(code);
        String error = rooms.join(clean, principal.getName());
        if (error != null) {
            redirect.addFlashAttribute("roomError", error);
            return "redirect:/";
        }
        return "redirect:/room/" + clean;
    }

    /** Lobby. Opening a shared link /room/ABCDE also joins the room. */
    @GetMapping("/room/{code}")
    public String lobby(@PathVariable String code, Principal principal, Model model, RedirectAttributes redirect) {
        String clean = RoomService.clean(code);
        String error = rooms.join(clean, principal.getName());
        if (error != null) {
            redirect.addFlashAttribute("roomError", error);
            return "redirect:/";
        }
        GameRoom r = rooms.find(clean).orElseThrow();
        if (r.getStatus() != RoomStatus.LOBBY) {
            return "redirect:/room/" + clean + "/play";
        }
        model.addAttribute("code", clean);
        model.addAttribute("username", principal.getName());
        model.addAttribute("isHost", r.getHost().equals(principal.getName()));
        return "room";
    }

    @GetMapping("/room/{code}/play")
    public String play(@PathVariable String code, Principal principal, Model model, RedirectAttributes redirect) {
        String clean = RoomService.clean(code);
        Optional<GameRoom> found = rooms.find(clean);
        if (found.isEmpty() || !found.get().getMembers().contains(principal.getName())) {
            redirect.addFlashAttribute("roomError", "You are not part of room " + clean + ".");
            return "redirect:/";
        }
        GameRoom r = found.get();
        if (r.getStatus() == RoomStatus.LOBBY) {
            return "redirect:/room/" + clean;
        }
        model.addAttribute("tiles", boardService.tiles());
        model.addAttribute("names", r.getMembers());
        model.addAttribute("username", principal.getName());
        model.addAttribute("resume", false);
        model.addAttribute("room", Map.of("code", clean, "seat", r.getMembers().indexOf(principal.getName())));
        return "game";
    }
}
