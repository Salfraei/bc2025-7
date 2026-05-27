require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const swaggerUi = require("swagger-ui-express");
const { Command } = require("commander");
const { Pool } = require("pg");

const program = new Command();

program
  .option("-h, --host <host>", "server host", process.env.HOST || "0.0.0.0")
  .option("-p, --port <port>", "server port", process.env.PORT || 3000)
  .option("-c, --cache <path>", "cache path", process.env.CACHE_PATH || "./cache");

program.parse();
const options = program.opts();

if (!fs.existsSync(options.cache)) {
  fs.mkdirSync(options.cache, { recursive: true });
}

if (!fs.existsSync("./uploads")) {
  fs.mkdirSync("./uploads");
}

// Конфігурація підключення до бази даних PostgreSQL через змінні оточення
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
  database: process.env.DB_NAME || "inventory_db"
});

pool.connect()
  .then(() => console.log("Connected to PostgreSQL database successfully."))
  .catch(err => console.error("Database connection error:", err.stack));

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const upload = multer({ dest: "uploads/" });

// Статичні HTML форми
app.get("/RegisterForm.html", (req, res) => {
  res.sendFile(path.join(__dirname, "RegisterForm.html"));
});

app.get("/SearchForm.html", (req, res) => {
  res.sendFile(path.join(__dirname, "SearchForm.html"));
});

// REST API Ендпоінти з інтеграцією БД
app.post("/register", upload.single("photo"), async (req, res) => {
  const { inventory_name, description } = req.body;

  if (!inventory_name) {
    return res.sendStatus(400);
  }

  const photoName = req.file ? req.file.filename : null;

  try {
    const result = await pool.query(
      "INSERT INTO inventory (inventory_name, description, photo) VALUES ($1, $2, $3) RETURNING *",
      [inventory_name, description || "", photoName]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.get("/inventory", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM inventory ORDER BY id ASC");
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.get("/inventory/:id", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM inventory WHERE id = $1", [req.params.id]);
    
    if (result.rows.length === 0) {
      return res.sendStatus(404);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.put("/inventory/:id", async (req, res) => {
  const { inventory_name, description } = req.body;
  try {
    const result = await pool.query(
      "UPDATE inventory SET inventory_name = COALESCE($1, inventory_name), description = COALESCE($2, description) WHERE id = $3 RETURNING *",
      [inventory_name, description, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.sendStatus(404);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.get("/inventory/:id/photo", async (req, res) => {
  try {
    const result = await pool.query("SELECT photo FROM inventory WHERE id = $1", [req.params.id]);
    
    if (result.rows.length === 0 || !result.rows[0].photo) {
      return res.sendStatus(404);
    }

    res.type("image/jpeg");
    res.sendFile(path.join(__dirname, "uploads", result.rows[0].photo));
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.put("/inventory/:id/photo", upload.single("photo"), async (req, res) => {
  if (!req.file) {
    return res.sendStatus(400);
  }

  try {
    const result = await pool.query(
      "UPDATE inventory SET photo = $1 WHERE id = $2 RETURNING *",
      [req.file.filename, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.sendStatus(404);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.delete("/inventory/:id", async (req, res) => {
  try {
    const result = await pool.query("DELETE FROM inventory WHERE id = $1 RETURNING *", [req.params.id]);
    
    if (result.rows.length === 0) {
      return res.sendStatus(404);
    }
    res.sendStatus(200);
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

app.post("/search", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM inventory WHERE id = $1", [req.body.id]);
    
    if (result.rows.length === 0) {
      return res.sendStatus(404);
    }

    const item = result.rows[0];
    let description = item.description;

    if (req.body.has_photo === "true" && item.photo) {
      description += ` Photo: /inventory/${item.id}/photo`;
    }

    res.json({
      id: item.id,
      inventory_name: item.inventory_name,
      description
    });
  } catch (err) {
    console.error(err);
    res.sendStatus(500);
  }
});

// Swagger документація
const swaggerDoc = require("./swagger.json");
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDoc));

app.use((req, res) => {
  res.sendStatus(405);
});

app.listen(options.port, options.host, () => {
  console.log(`Server started: http://0.0.0.0:${options.port}`);
});