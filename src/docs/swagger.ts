// import fp from "fastify-plugin";
// import swagger from "@fastify/swagger";
// import swaggerUI from "@fastify/swagger";

// export default fp(async (app) => {
//   app.register(swagger, {
//     openapi: {
//       info: {
//         title: "VerifyIDX API",
//         description: "Documentação das rotas da API do Middleware VerifyIDX",
//         version: "1.0.0",
//       },
//       servers: [
//         { url: "http://localhost:3355", description: "Dev Server" },
//       ],
//       components: {
//         securitySchemes: {
//           bearerAuth: {
//             type: "http",
//             scheme: "bearer",
//           },
//         },
//       },
//     },
//   });

//   app.register(swaggerUI, {
//     routePrefix: "/docs",
//     uiConfig: {
//       docExpansion: "list",
//       deepLinking: false,
//     },
//   });
// });
