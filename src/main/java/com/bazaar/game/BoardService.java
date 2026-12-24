package com.bazaar.game;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Builds the 28-square board: 4 corners, 16 cities, 3 railways, 3 chance, 2 tax. */
@Service
public class BoardService {

    private final List<Tile> tiles = new ArrayList<>();

    public BoardService() {
        corner(0, "START", "START", "start");
        city("Patna", "brown", "#8d5524", 600);
        special("Chance", "CHANCE", "chance", 0);
        city("Ranchi", "brown", "#8d5524", 700);
        city("Bhopal", "lightblue", "#5fb8de", 1000);
        railway("Howrah Junction");
        city("Raipur", "lightblue", "#5fb8de", 1000);
        corner(7, "Jail", "JAIL", "jail");

        city("Lucknow", "pink", "#e0457b", 1400);
        special("Chance", "CHANCE", "chance", 0);
        city("Kanpur", "pink", "#e0457b", 1400);
        city("Ahmedabad", "orange", "#f08a24", 1800);
        special("Income Tax", "TAX", "tax", 1000);
        city("Surat", "orange", "#f08a24", 1800);
        corner(14, "Vishram", "PARKING", "parking");

        city("Jaipur", "red", "#d62828", 2200);
        city("Udaipur", "red", "#d62828", 2200);
        special("Chance", "CHANCE", "chance", 0);
        city("Hyderabad", "yellow", "#e6b800", 2600);
        railway("Mumbai CST");
        city("Bengaluru", "yellow", "#e6b800", 2800);
        corner(21, "Go to Jail", "GOTOJAIL", "gotojail");

        city("Kolkata", "green", "#2a9d4f", 3200);
        city("Chennai", "green", "#2a9d4f", 3200);
        special("Luxury Tax", "TAX", "tax", 1500);
        railway("New Delhi Station");
        city("Delhi", "blue", "#1f4db8", 4000);
        city("Mumbai", "blue", "#1f4db8", 4500);
    }

    public List<Tile> tiles() {
        return Collections.unmodifiableList(tiles);
    }

    private void corner(int expectedIndex, String name, String type, String icon) {
        add(name, type, "", "", 0, 0, 0, icon);
    }

    private void city(String name, String group, String color, int price) {
        add(name, "PROPERTY", group, color, price, price / 10, price / 2, "monument");
    }

    private void railway(String name) {
        add(name, "RAILWAY", "railway", "#333333", 2000, 250, 0, "railway");
    }

    private void special(String name, String type, String icon, int amount) {
        add(name, type, "", "", amount, 0, 0, icon);
    }

    private void add(String name, String type, String group, String color,
                     int price, int rent, int houseCost, String icon) {
        int i = tiles.size();
        int row;
        int col;
        if (i <= 7) {            // bottom edge, right to left
            row = 8;
            col = 8 - i;
        } else if (i <= 14) {    // left edge, bottom to top
            col = 1;
            row = 8 - (i - 7);
        } else if (i <= 21) {    // top edge, left to right
            row = 1;
            col = 1 + (i - 14);
        } else {                 // right edge, top to bottom
            col = 8;
            row = 1 + (i - 21);
        }
        tiles.add(new Tile(i, name, type, group, color, price, rent, houseCost, icon, row, col));
    }
}
