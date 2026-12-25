package com.bazaar.game;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/**
 * THE LOGIN FIX: without this class Spring Security had no way to look users up in MySQL,
 * so it created a throw-away in-memory user and every real login failed.
 */
@Service
public class AppUserDetailsService implements UserDetailsService {

    private final AppUserRepository users;

    public AppUserDetailsService(AppUserRepository users) {
        this.users = users;
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        AppUser u = users.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("No user named " + username));
        return User.withUsername(u.getUsername())
                .password(u.getPassword())
                .roles("ADMIN".equalsIgnoreCase(u.getRole()) ? "ADMIN" : "PLAYER")
                .build();
    }
}
