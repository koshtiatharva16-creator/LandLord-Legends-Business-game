package com.bazaar.game;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.util.Comparator;
import java.util.List;

@Controller
@RequestMapping("/admin")
public class AdminController {

    private final AppUserRepository users;
    private final RoomRepository rooms;
    private final SavedGameRepository saves;
    private final UserReportRepository reports;
    private final UserFeedbackRepository feedback;

    public AdminController(AppUserRepository users, RoomRepository rooms, SavedGameRepository saves,
                           UserReportRepository reports, UserFeedbackRepository feedback) {
        this.users = users;
        this.rooms = rooms;
        this.saves = saves;
        this.reports = reports;
        this.feedback = feedback;
    }

    @GetMapping
    public String dashboard(Model model, Authentication authentication) {
        List<AppUser> allUsers = users.findAll(Sort.by(Sort.Direction.DESC, "id"));
        List<AppUser> topPlayers = allUsers.stream()
                .sorted(Comparator.comparingInt(AppUser::getGames).reversed()
                        .thenComparing(Comparator.comparingInt(AppUser::getWins).reversed()))
                .limit(8)
                .toList();

        model.addAttribute("totalUsers", allUsers.size());
        model.addAttribute("totalWins", allUsers.stream().mapToInt(AppUser::getWins).sum());
        model.addAttribute("activeRooms", rooms.findAll().stream()
                .filter(room -> room.getStatus() != RoomStatus.FINISHED).count());
        model.addAttribute("savedGames", saves.count());
        model.addAttribute("users", allUsers);
        model.addAttribute("topPlayers", topPlayers);
        model.addAttribute("openReports", reports.findAllByOrderByCreatedAtDesc().stream()
                .filter(report -> !"CLOSED".equals(report.getStatus())).count());
        model.addAttribute("reports", reports.findAllByOrderByCreatedAtDesc());
        model.addAttribute("feedback", feedback.findAllByOrderByCreatedAtDesc());
        model.addAttribute("adminName", authentication.getName());
        return "admin";
    }

    @PostMapping("/reset-stats")
    public String resetStats(@RequestParam Long id, RedirectAttributes attributes) {
        AppUser user = users.findById(id).orElse(null);
        if (user != null) {
            user.setWins(0);
            user.setLosses(0);
            users.save(user);
            attributes.addFlashAttribute("message", "Stats reset for " + user.getUsername() + ".");
        }
        return "redirect:/admin";
    }

    @PostMapping("/report/status")
    public String updateReportStatus(@RequestParam Long id,
                                     @RequestParam String status,
                                     RedirectAttributes attributes) {
        UserReport report = reports.findById(id).orElse(null);
        if (report != null && List.of("OPEN", "IN_REVIEW", "CLOSED").contains(status)) {
            report.setStatus(status);
            reports.save(report);
            attributes.addFlashAttribute("message", "Report status updated.");
        }
        return "redirect:/admin#reports";
    }
}
