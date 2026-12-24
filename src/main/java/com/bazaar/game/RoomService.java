package com.bazaar.game;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class RoomService {

    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // no O/0, I/1
    public static final int MAX_PLAYERS = 4;

    public record Result(int status, int version, String error) {
        public boolean ok() { return status == 200; }
    }

    private final RoomRepository rooms;
    private final AppUserRepository users;
    private final ObjectMapper mapper;
    private final SecureRandom random = new SecureRandom();

    public RoomService(RoomRepository rooms, AppUserRepository users, ObjectMapper mapper) {
        this.rooms = rooms;
        this.users = users;
        this.mapper = mapper;
    }

    public static String clean(String code) {
        return code == null ? "" : code.trim().toUpperCase(Locale.ROOT);
    }

    public Optional<GameRoom> find(String code) {
        return rooms.findByCode(clean(code));
    }

    public List<GameRoom> activeRooms(String username) {
        return rooms.findActiveFor(username, RoomStatus.FINISHED);
    }

    @Transactional
    public GameRoom create(String username) {
        GameRoom r = new GameRoom();
        r.setCode(newCode());
        r.setHost(username);
        r.getMembers().add(username);
        return rooms.save(r);
    }

    private String newCode() {
        String code;
        do {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 5; i++) {
                sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
            }
            code = sb.toString();
        } while (rooms.existsByCode(code));
        return code;
    }

    /** Returns null when the user is in the room afterwards, otherwise an error message. */
    @Transactional
    public String join(String code, String username) {
        Optional<GameRoom> found = rooms.lockByCode(clean(code));
        if (found.isEmpty()) {
            return "No room with code " + clean(code) + ". Check the code and try again.";
        }
        GameRoom r = found.get();
        if (r.getMembers().contains(username)) {
            return null;
        }
        if (r.getStatus() != RoomStatus.LOBBY) {
            return "That game has already started.";
        }
        if (r.getMembers().size() >= MAX_PLAYERS) {
            return "That room is full (" + MAX_PLAYERS + " players).";
        }
        r.getMembers().add(username);
        return null;
    }

    @Transactional
    public String start(String code, String username) {
        GameRoom r = rooms.lockByCode(clean(code)).orElse(null);
        if (r == null) return "No such room.";
        if (!r.getHost().equals(username)) return "Only the host can start the game.";
        if (r.getStatus() != RoomStatus.LOBBY) return "The game has already started.";
        if (r.getMembers().size() < 2) return "You need at least 2 players.";
        r.setStatus(RoomStatus.PLAYING);
        return null;
    }

    /**
     * Stores a new game state. Only the player whose turn it is (according to the state already stored)
     * may change it. Seat 0 (the host) sets up the very first state.
     */
    @Transactional
    public Result push(String code, String username, int baseVersion, String stateJson) {
        GameRoom r = rooms.lockByCode(clean(code)).orElse(null);
        if (r == null) return new Result(404, 0, "No such room.");
        int seat = r.getMembers().indexOf(username);
        if (seat < 0) return new Result(403, r.getStateVersion(), "You are not in this room.");
        if (r.getStatus() != RoomStatus.PLAYING) return new Result(409, r.getStateVersion(), "The game is not running.");
        if (baseVersion != r.getStateVersion()) return new Result(409, r.getStateVersion(), "Your copy was out of date.");
        if (stateJson == null || stateJson.length() > 200_000) return new Result(413, r.getStateVersion(), "State too large.");
        try {
            mapper.readTree(stateJson);
        } catch (Exception e) {
            return new Result(400, r.getStateVersion(), "Bad state.");
        }
        if (r.getStateJson() == null) {
            if (seat != 0) return new Result(403, r.getStateVersion(), "Waiting for the host to set up the game.");
        } else if (turnOf(r.getStateJson()) != seat) {
            return new Result(403, r.getStateVersion(), "It is not your turn.");
        }
        r.setStateJson(stateJson);
        r.setStateVersion(r.getStateVersion() + 1);
        return new Result(200, r.getStateVersion(), null);
    }

    private int turnOf(String json) {
        try {
            return mapper.readTree(json).path("S").path("turn").asInt(-1);
        } catch (Exception e) {
            return -1;
        }
    }

    /** Ends the room and updates everyone's win/loss record. Safe to call more than once. */
    @Transactional
    public String finish(String code, String username, int winnerSeat) {
        GameRoom r = rooms.lockByCode(clean(code)).orElse(null);
        if (r == null) return "No such room.";
        if (!r.getMembers().contains(username)) return "You are not in this room.";
        if (r.getStatus() == RoomStatus.FINISHED) return null;
        if (winnerSeat < 0 || winnerSeat >= r.getMembers().size()) return "Bad winner.";
        r.setStatus(RoomStatus.FINISHED);
        for (int seat = 0; seat < r.getMembers().size(); seat++) {
            AppUser u = users.findByUsername(r.getMembers().get(seat)).orElse(null);
            if (u == null) continue;
            if (seat == winnerSeat) u.addWin(); else u.addLoss();
            users.save(u);
        }
        return null;
    }

    /** What the browser polls. The full game state is only included when it changed. */
    public Map<String, Object> view(GameRoom r, String username, int sinceVersion) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("code", r.getCode());
        m.put("status", r.getStatus().name());
        m.put("host", r.getHost());
        m.put("members", List.copyOf(r.getMembers()));
        m.put("seat", r.getMembers().indexOf(username));
        m.put("version", r.getStateVersion());
        boolean changed = sinceVersion != r.getStateVersion();
        m.put("changed", changed);
        if (changed && r.getStateJson() != null) {
            try {
                m.put("state", mapper.readTree(r.getStateJson()));
            } catch (Exception ignored) {
                // a corrupt state is simply not sent
            }
        }
        return m;
    }
    
}
