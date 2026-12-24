package com.bazaar.game;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import java.util.Map;
@RestController
@RequestMapping("/api/game")
public class GameSaveController {
 private final AppUserRepository users; private final SavedGameRepository saves;
 public GameSaveController(AppUserRepository u,SavedGameRepository s){users=u;saves=s;}
 @GetMapping("/load") public Map<String,Object> load(Authentication auth){
  return saves.findByUserUsername(auth.getName()).<Map<String,Object>>map(g->Map.of("saved",true,"state",g.getGameState()))
   .orElse(Map.of("saved",false));
 }
 @PostMapping("/save") public ResponseEntity<?> save(Authentication auth,@RequestBody Map<String,Object> body){
  Object state=body.get("state"); if(!(state instanceof String) || ((String)state).length()>1000000)
   return ResponseEntity.badRequest().body(Map.of("error","Invalid game state"));
  AppUser user=users.findByUsername(auth.getName()).orElseThrow();
  SavedGame game=saves.findByUserUsername(auth.getName()).orElseGet(SavedGame::new);
  game.setUser(user);game.setGameState((String)state);saves.save(game);
  return ResponseEntity.ok(Map.of("saved",true));
 }
 @PostMapping("/finish") public ResponseEntity<?> finish(Authentication auth,@RequestBody Map<String,Object> body){
  AppUser user=users.findByUsername(auth.getName()).orElseThrow();
  String result=String.valueOf(body.getOrDefault("result",""));
  if("win".equals(result)) user.addWin(); else if("loss".equals(result)) user.addLoss(); else return ResponseEntity.badRequest().build();
  users.save(user);saves.findByUserUsername(auth.getName()).ifPresent(saves::delete);
  return ResponseEntity.ok(Map.of("wins",user.getWins(),"losses",user.getLosses()));
 }
}
