# 2048 Game

A modern implementation of the classic 2048 puzzle game built with React, TypeScript, and Vite.

## Overview

This is a web-based version of the popular 2048 game where players combine numbered tiles to create a tile with the value 2048.

## Tech Stack

- React 19.2.3 - UI framework
- TypeScript 5.9.3 - Type-safe JavaScript
- Vite 7.2.4 - Lightning-fast build tool
- Tailwind CSS 4.1.17 - Utility-first CSS framework
- Tailwind Merge 3.4.0 - Merge Tailwind CSS classes

## Installation

### Prerequisites

- Node.js 18+ and npm/yarn

### Setup

```bash
npm install
```

This installs all dependencies listed in `package.json`.

## Running the Project

### Development Server

Start the development server with hot reload:

```bash
npm run dev
```

The application will be available at `http://localhost:5173` (or the next available port).

### Build for Production

Create an optimized production build:

```bash
npm run build
```

### Preview Production Build

Preview the production build locally:

```bash
npm run preview
```

## Project Structure

```
2048-game/
├── src/
│   ├── App.tsx          # Main app component
│   ├── main.tsx         # Entry point
│   ├── index.css        # Global styles
│   └── utils/           # Utility functions
├── index.html           # HTML template
├── vite.config.ts       # Vite configuration
├── tsconfig.json        # TypeScript configuration
└── package.json         # Project dependencies
```

## How to Play

- **Arrow Keys** or **WASD** - Move tiles in the direction pressed
- **Goal** - Combine tiles with the same number to create larger numbers, ultimately reaching 2048
- **Game Over** - The game ends when no more moves are possible

## Development

The project uses TypeScript for type safety and Vite for fast development and optimized builds. Tailwind CSS is used for styling with utility-first classes.

To modify the game logic, edit the files in `src/utils/` and React components in `src/`.

## License

This project is part of a portfolio/learning exercise.
