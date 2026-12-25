package com.bazaar.game;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.Authentication;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
@Controller
public class AccountController {
 private final AppUserRepository users; private final PasswordEncoder encoder;
 public AccountController(AppUserRepository u, PasswordEncoder e){users=u;encoder=e;}
 @GetMapping("/register") public String register(){return "register";}
 @PostMapping("/register") public String create(@RequestParam String username,@RequestParam String password,RedirectAttributes ra){
  String name=username==null?"":username.trim();
  if(!name.matches("[A-Za-z0-9_]{3,40}") || password==null || password.length()<8){
   ra.addFlashAttribute("error","Username: 3-40 letters/numbers/underscore. Password: at least 8 characters."); return "redirect:/register";
  }
  if(users.existsByUsername(name)){ra.addFlashAttribute("error","Username already exists.");return "redirect:/register";}
  AppUser u=new AppUser();u.setUsername(name);u.setPassword(encoder.encode(password));u.setRole("PLAYER");users.save(u);
  ra.addFlashAttribute("message","Account created. Please log in.");return "redirect:/login";
 }
 @GetMapping("/login") public String login(){return "login";}
 @GetMapping("/stats") public String stats(Authentication auth,Model model){
  AppUser u=users.findByUsername(auth.getName()).orElseThrow();
  model.addAttribute("user",u);return "stats";
 }
}
