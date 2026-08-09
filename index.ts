import index from "./src/index.html";

// Development server. Bun's bundler handles the TypeScript, the CSS import and
// hot reload straight from the HTML entry point, so there is no build step.

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  routes: {
    "/": index,
  },
  development: {
    hmr: true,
    console: true,
  },
});

console.log(`Crypt of the Hollow Lamp — http://localhost:${server.port}`);
