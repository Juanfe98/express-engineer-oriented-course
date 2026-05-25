import express from "express";

const app = express();

const PORT = process.env.port || 3000;

// The second callback is call the `RequestHandler` -> Is a callback fn that will recieve the request and response objects.
app.get("/", (req, res) => {
  res.send("Hello World");
});

app.listen(PORT, () => {
  console.log("App listening");
});
