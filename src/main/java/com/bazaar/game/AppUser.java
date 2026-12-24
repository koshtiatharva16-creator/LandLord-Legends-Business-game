package com.bazaar.game;

import jakarta.persistence.*;

@Entity
@Table(name = "app_users")
public class AppUser {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 40)
    private String username;

    @Column(nullable = false)
    private String password;

    @Column(nullable = false)
    private int wins = 0;

    @Column(nullable = false)
    private int losses = 0;

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public void setUsername(String v) { username = v; }
    public String getPassword() { return password; }
    public void setPassword(String v) { password = v; }
    public int getWins() { return wins; }
    public int getLosses() { return losses; }
    public void addWin() { wins++; }
    public void addLoss() { losses++; }

    public int getGames() { return wins + losses; }

    public int getWinRate() {
        int g = getGames();
        return g == 0 ? 0 : Math.round(100f * wins / g);
    }
}
