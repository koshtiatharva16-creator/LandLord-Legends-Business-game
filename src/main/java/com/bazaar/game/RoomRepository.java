package com.bazaar.game;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface RoomRepository extends JpaRepository<GameRoom, Long> {

    Optional<GameRoom> findByCode(String code);

    boolean existsByCode(String code);

    /** Row lock, so two players can never overwrite each other's update. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from GameRoom r where r.code = :code")
    Optional<GameRoom> lockByCode(@Param("code") String code);

    @Query("select r from GameRoom r join r.members m where m = :user and r.status <> :done order by r.createdAt desc")
    List<GameRoom> findActiveFor(@Param("user") String user, @Param("done") RoomStatus done);
}
