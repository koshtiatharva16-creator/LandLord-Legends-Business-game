package com.bazaar.game;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavedGameRepository extends JpaRepository<SavedGame, Long> {
    Optional<SavedGame> findByUserUsername(String username);
}
