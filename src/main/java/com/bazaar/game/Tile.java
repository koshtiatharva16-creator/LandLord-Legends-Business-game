package com.bazaar.game;

/**
 * One square on the board. For TAX squares, "price" is the tax amount.
 * row/col place the square on the 8x8 CSS grid that draws the board.
 */
public record Tile(int index, String name, String type, String group, String color,
        int price, int rent, int houseCost, String icon, int row, int col) {
}
