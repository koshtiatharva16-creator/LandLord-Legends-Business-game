package com.bazaar.game;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
public class SupportController {
    private final UserReportRepository reports;
    private final UserFeedbackRepository feedback;

    public SupportController(UserReportRepository reports, UserFeedbackRepository feedback) {
        this.reports = reports;
        this.feedback = feedback;
    }

    @PostMapping("/support/report")
    public String submitReport(Authentication auth,
                               @RequestParam String category,
                               @RequestParam String subject,
                               @RequestParam String description,
                               RedirectAttributes attributes) {
        String cleanSubject = subject == null ? "" : subject.trim();
        String cleanDescription = description == null ? "" : description.trim();
        if (cleanSubject.isEmpty() || cleanDescription.isEmpty()) {
            attributes.addFlashAttribute("supportError", "Please add both a subject and report details.");
            return "redirect:/";
        }
        UserReport report = new UserReport();
        report.setUsername(auth.getName());
        report.setCategory(category == null ? "Other" : category.trim());
        report.setSubject(cleanSubject.length() > 150 ? cleanSubject.substring(0, 150) : cleanSubject);
        report.setDescription(cleanDescription.length() > 2000 ? cleanDescription.substring(0, 2000) : cleanDescription);
        reports.save(report);
        attributes.addFlashAttribute("supportMessage", "Your report was submitted successfully.");
        return "redirect:/";
    }

    @PostMapping("/support/feedback")
    public String submitFeedback(Authentication auth,
                                 @RequestParam int rating,
                                 @RequestParam String title,
                                 @RequestParam String message,
                                 RedirectAttributes attributes) {
        String cleanTitle = title == null ? "" : title.trim();
        String cleanMessage = message == null ? "" : message.trim();
        if (rating < 1 || rating > 5 || cleanTitle.isEmpty() || cleanMessage.isEmpty()) {
            attributes.addFlashAttribute("supportError", "Please add a rating, title and feedback.");
            return "redirect:/";
        }
        UserFeedback entry = new UserFeedback();
        entry.setUsername(auth.getName());
        entry.setRating(rating);
        entry.setTitle(cleanTitle.length() > 150 ? cleanTitle.substring(0, 150) : cleanTitle);
        entry.setMessage(cleanMessage.length() > 2000 ? cleanMessage.substring(0, 2000) : cleanMessage);
        feedback.save(entry);
        attributes.addFlashAttribute("supportMessage", "Thank you! Your feedback was submitted.");
        return "redirect:/";
    }
}
