# Alien: 8-bit Escape!

![Xenomorph](/assets/xenomorph.png?height=300&width=300)

Join the adventure in 8-bit Alien Escape, a thrilling multiplayer 2D game. Navigate through a space station maze, avoid face huggers and xenomorphs, and survive the challenges. Play as humans, androids, or aliens in this immersive web app built with Next.js and Neon Postgres. This project was created as a submission for [LWJ Web Dev Challenge Hackathon 7: Spooky Apps](https://www.learnwithjason.dev/blog/web-dev-challenge-s1e7-spooky-hackathon).

## The games

- **8lien in 3D** (`/play`, sign-in required): the maze game as a first-person pixel shooter in five decks. Play as
  Ripley, Hicks, Bishop or the Alien, manage weapons, armor and a pack, fight facehuggers, xenomorphs,
  chestbursters and androids, and reach the airlock. The run is saved to your
  account at the start of each deck and at save terminals.
- **The maze** (`/maze`): the original 8-bit escape game described above.

The engine is in `packages/game` and imports nothing from Next.js or the sign-in code. Saving goes through one
`SaveStore` service, so another host, such as a desktop build, can supply its own.

## Tech Stack

- **Frontend**: Next.js, React, Tailwind CSS
- **Game**: three.js for rendering, XState for game flow, doors and enemy behavior, Effect for services, schemas and typed errors
- **Sign-in**: Better Auth with Google
- **Repository**: Turborepo with pnpm workspaces
- **Database**: Neon Postgres with Drizzle ORM
- **Hosting**: Vercel
- **AI Assistant**: v0.dev

## Images

The maze game's 8-bit sprites live in `apps/web/assets/` and are bundled with the app. The 3D game's enemy sheets in `apps/web/assets/game/` are made from them; its walls, items and weapons are drawn in code, in `packages/game/src/art.ts`. The repository is the source of truth for them, so keep a copy here even if they are also hosted elsewhere.

## Getting Started

To run this project locally, follow these steps:

The repository is a Turborepo: the site is in `apps/web`, the database schema and migrations in
`packages/db`, the Better Auth setup in `packages/auth`, and the game engine in `packages/game`. Run the commands below from the root.

1. Clone the repository:

   ```
   git clone https://github.com/dubscode/8lien.git
   cd 8lien
   ```

2. Install dependencies (Node 24 and pnpm):

   ```
   pnpm install
   ```

3. Set up environment variables:
   Copy `apps/web/.env.example` to `apps/web/.env.local` and set the Neon connection string and the sign-in values:

   ```
   DATABASE_URL=your_neon_connection_string
   BETTER_AUTH_SECRET=output_of_openssl_rand_base64_32
   BETTER_AUTH_URL=http://localhost:3000
   GOOGLE_CLIENT_ID=your_google_oauth_client_id
   GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
   ```

   The Google OAuth client (type Web application) needs the redirect URI
   `http://localhost:3000/api/auth/callback/google`. The game works signed out without the Google values.

4. Create the database tables and start the development server:

   ```
   pnpm db:migrate
   pnpm dev
   ```

5. Open `http://localhost:3000` in your browser to see the application.

## Contributing

This project was created for a hackathon, but we welcome contributions! If you have ideas for improvements or new features, feel free to:

1. Fork the repository
2. Create a new branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- Thanks to the organizers of [LWJ Web Dev Challenge Hackathon 7: Spooky Apps](https://www.learnwithjason.dev/blog/web-dev-challenge-s1e7-spooky-hackathon)
- Shoutout to the amazing APIs and services that made this project possible:
  - Neon
  - Next.js
  - ChatGPT to help create better prompts
  - v0.dev for making the UI much easier and faster to create

## Contact

Daniel Wise - [Portfolio](https://www.danwise.dev) - hi@danwise.dev

Live Application: [https://8lien.app](https://8lien.app)

Project Link: [https://github.com/dubscode/8lien](https://github.com/dubscode/8lien)
