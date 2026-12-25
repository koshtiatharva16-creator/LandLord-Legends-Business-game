package com.bazaar.game;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class AdminBootstrap implements ApplicationRunner {

    private final AppUserRepository users;
    private final PasswordEncoder encoder;

    @Value("${business-game.admin.username:admin}")
    private String username;

    @Value("${business-game.admin.password:admin123}")
    private String password;

    public AdminBootstrap(AppUserRepository users, PasswordEncoder encoder) {
        this.users = users;
        this.encoder = encoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        AppUser admin = users.findByUsername(username).orElseGet(AppUser::new);
        if (admin.getId() == null) {
            admin.setUsername(username);
            admin.setPassword(encoder.encode(password));
        }
        admin.setRole("ADMIN");
        users.save(admin);
    }
}
