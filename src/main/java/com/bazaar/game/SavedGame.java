package com.bazaar.game;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "saved_games")
public class SavedGame {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @OneToOne(optional = false)
    @JoinColumn(name = "user_id", unique = true)
    private AppUser user;
    @Column(name = "game_state", nullable = false, columnDefinition = "LONGTEXT")
    private String gameState;
    @Column(name = "updated_at")
    private LocalDateTime updatedAt = LocalDateTime.now();

    public Long getId() {
        return id;
    }

    public AppUser getUser() {
        return user;
    }

    public void setUser(AppUser u) {
        user = u;
    }

    public String getGameState() {
        return gameState;
    }

    public void setGameState(String s) {
        gameState = s;
        updatedAt = LocalDateTime.now();
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
