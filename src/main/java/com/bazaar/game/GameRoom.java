package com.bazaar.game;

import jakarta.persistence.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** An online room. Players join with a short code. The live game state is stored here as JSON. */
@Entity
@Table(name = "game_rooms")
public class GameRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 8)
    private String code;

    @Column(nullable = false, length = 40)
    private String host;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private RoomStatus status = RoomStatus.LOBBY;

    /** Index in this list = seat number = player number in the game. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "room_members", joinColumns = @JoinColumn(name = "room_id"))
    @OrderColumn(name = "seat")
    @Column(name = "username", length = 40)
    private List<String> members = new ArrayList<>();

    @Column(columnDefinition = "LONGTEXT")
    private String stateJson;

    @Column(nullable = false)
    private int stateVersion = 0;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getHost() { return host; }
    public void setHost(String host) { this.host = host; }
    public RoomStatus getStatus() { return status; }
    public void setStatus(RoomStatus status) { this.status = status; }
    public List<String> getMembers() { return members; }
    public String getStateJson() { return stateJson; }
    public void setStateJson(String stateJson) { this.stateJson = stateJson; }
    public int getStateVersion() { return stateVersion; }
    public void setStateVersion(int stateVersion) { this.stateVersion = stateVersion; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
