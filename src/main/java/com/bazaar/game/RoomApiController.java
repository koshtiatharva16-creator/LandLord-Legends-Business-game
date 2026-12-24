package com.bazaar.game;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;
import java.util.Optional;

/** JSON endpoints that the lobby page and game.js poll and post to. */
@RestController
@RequestMapping("/api/room")
public class RoomApiController {

    private final RoomService rooms;

    public RoomApiController(RoomService rooms) {
        this.rooms = rooms;
    }

    @GetMapping("/{code}/state")
    public ResponseEntity<?> state(@PathVariable String code,
                                   @RequestParam(name = "v", defaultValue = "-1") int since,
                                   Principal principal) {
        Optional<GameRoom> room = rooms.find(code);
        if (room.isEmpty()) {
            return ResponseEntity.status(404).body(Map.of("error", "No such room."));
        }
        if (!room.get().getMembers().contains(principal.getName())) {
            return ResponseEntity.status(403).body(Map.of("error", "You are not in this room."));
        }
        return ResponseEntity.ok(rooms.view(room.get(), principal.getName(), since));
    }

    @PostMapping("/{code}/start")
    public ResponseEntity<?> start(@PathVariable String code, Principal principal) {
        String error = rooms.start(code, principal.getName());
        return error == null ? ResponseEntity.ok(Map.of("ok", true))
                             : ResponseEntity.badRequest().body(Map.of("error", error));
    }

    @PostMapping("/{code}/state")
    public ResponseEntity<?> push(@PathVariable String code, @RequestBody JsonNode body, Principal principal) {
        JsonNode state = body.get("state");
        if (state == null || !state.isObject()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Missing state."));
        }
        RoomService.Result r = rooms.push(code, principal.getName(), body.path("version").asInt(-1), state.toString());
        if (r.ok()) {
            return ResponseEntity.ok(Map.of("version", r.version()));
        }
        return ResponseEntity.status(r.status()).body(Map.of("error", r.error(), "version", r.version()));
    }

    @PostMapping("/{code}/finish")
    public ResponseEntity<?> finish(@PathVariable String code, @RequestBody JsonNode body, Principal principal) {
        String error = rooms.finish(code, principal.getName(), body.path("winnerSeat").asInt(-1));
        return error == null ? ResponseEntity.ok(Map.of("ok", true))
                             : ResponseEntity.badRequest().body(Map.of("error", error));
    }
}
