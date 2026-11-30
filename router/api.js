import express from "express";
import jwt from "jsonwebtoken";
import { Category_data, Product_Class, Product_data, Settings, users } from "../db/datastore.js";
import { sql, sql_arr, sql_with_transaction } from "../db/mysql.js";
import { requireTrustedOrigin } from "../middleware/requireTrustedOrigin.js";
export const apiRouter = express.Router();
const config = process.env;
let auctionRunInProgress = false;

apiRouter.get("/sidebar", (req, res) => {
  res.send(Category_data);
});
apiRouter.get("/products", async (req, res) => {
  if (req.query.category) {
    res.send(Product_data.filter((a) => a.category_id == req.query.category));
  } else {
    res.send(Product_data);
  }
});
apiRouter.get("/product", async (req, res) => {
  const product = await Product_Class.getProduct(req.query.id);
  if (!product) {
    return res.sendStatus(404);
  }
  return res.send(product);
});

apiRouter.get("/category", (req, res) => {
  if (req.query.id) {
    const category = Category_data.find((element) => element.id == req.query.id);
    if (!category) {
      return res.sendStatus(404);
    }
    return res.send(category);
  }

  res.send(Category_data);
});
apiRouter.get("/user", async (req, res) => {
  const users = await sql_arr(
    "select id, profile from Users where id = ?",
    [req.query.id]
  );
  if (users === undefined) {
    return res.sendStatus(500);
  }
  if (users.length === 0) {
    return res.sendStatus(404);
  }
  return res.send(users[0]);
});

const getAuthenticatedUserId = (req) => {
  try {
    const cookie = req.cookies?.jwt;
    const claims = jwt.verify(cookie, config.TOKEN_KEY);
    const userId = claims?.id ?? null;
    if (!userId || !users[userId]) {
      return null;
    }
    return userId;
  } catch (error) {
    return null;
  }
};

const requireAdmin = async (req, res, next) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.sendStatus(401);
  }

  const adminUsers = await sql_arr(
    "select acl from Users where id = ?",
    [userId]
  );
  if (adminUsers === undefined) {
    return res.sendStatus(500);
  }
  if (!Array.isArray(adminUsers) || adminUsers.length === 0) {
    return res.sendStatus(401);
  }
  if (Number(adminUsers[0].acl) !== 1) {
    return res.sendStatus(403);
  }

  return next();
};

apiRouter.get("/RegisterProduct", requireTrustedOrigin, async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.sendStatus(401);
  }

  const registrationTime = await Settings.get("RegisterTime");
  const now = Date.now();
  if (
    !registrationTime ||
    !Number.isFinite(Number(registrationTime.start)) ||
    !Number.isFinite(Number(registrationTime.end)) ||
    now < Number(registrationTime.start) ||
    now > Number(registrationTime.end)
  ) {
    return res.sendStatus(403);
  }

  const rawProductId = req.query.Product_id;
  const productId = Number(rawProductId);
  if (
    typeof rawProductId !== "string" ||
    rawProductId.trim() === "" ||
    !Number.isSafeInteger(productId) ||
    productId <= 0
  ) {
    return res.sendStatus(400);
  }

  const rawUserPrice = req.query.User_Price;
  if (typeof rawUserPrice !== "string" || rawUserPrice.trim() === "") {
    return res.sendStatus(400);
  }
  const userPrice = Number(rawUserPrice);
  if (!Number.isFinite(userPrice) || userPrice < 0) {
    return res.sendStatus(400);
  }

  const registrationResult = await sql_with_transaction(async (connection) => {
    const [products] = await connection.query(
      "SELECT id, active, price FROM Products WHERE id = ? FOR UPDATE",
      [productId]
    );
    if (products.length === 0) {
      return "not_found";
    }

    const product = products[0];
    const productIsActive =
      product.active === true ||
      product.active === "true" ||
      Number(product.active) === 1;
    if (!productIsActive) {
      return "inactive";
    }

    const minimumPrice = Number(product.price);
    if (!Number.isFinite(minimumPrice) || userPrice < minimumPrice) {
      return "invalid_price";
    }

    const [registrations] = await connection.query(
      "SELECT id FROM Suggestions WHERE Product_id = ? AND User_id = ?",
      [productId, userId]
    );

    if (registrations.length > 0) {
      await connection.query(
        "UPDATE Suggestions SET Price = ? WHERE Product_id = ? AND User_id = ?",
        [userPrice, productId, userId]
      );
    } else {
      await connection.query(
        "INSERT INTO Suggestions (User_id, Product_id, Price, Date) VALUES (?, ?, ?, ?)",
        [userId, productId, userPrice, Date.now()]
      );
    }

    return "saved";
  });

  if (registrationResult === undefined) {
    return res.sendStatus(500);
  }
  if (registrationResult === "not_found") {
    return res.sendStatus(404);
  }
  if (registrationResult === "inactive") {
    return res.sendStatus(409);
  }
  if (registrationResult === "invalid_price") {
    return res.sendStatus(400);
  }
  return res.send({ res: true });
});

apiRouter.get("/removeRegisterProduct", requireTrustedOrigin, async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.sendStatus(401);
  }

  const rawProductId = req.query.Product_id;
  const productId = Number(rawProductId);
  if (
    typeof rawProductId !== "string" ||
    rawProductId.trim() === "" ||
    !Number.isSafeInteger(productId) ||
    productId <= 0
  ) {
    return res.sendStatus(400);
  }

  const removed = await sql_with_transaction(async (connection) => {
    await connection.query(
      "SELECT id FROM Products WHERE id = ? FOR UPDATE",
      [productId]
    );
    await connection.query(
      "DELETE FROM Suggestions WHERE Product_id = ? AND User_id = ?",
      [productId, userId]
    );
    return true;
  });
  if (!removed) {
    return res.sendStatus(500);
  }
  return res.send({ res: true });
});
apiRouter.get("/checkRegisterProduct", async (req, res) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.sendStatus(401);
  }
  const registrations = await sql_arr("select * from Suggestions where Product_id = ? and User_id = ?", [req.query.Product_id, userId]);
  if (registrations === undefined) {
    return res.sendStatus(500);
  }
  if (registrations.length > 0) {
    return res.send(true);
  }
  return res.send(false);
});
apiRouter.post("/postADS", requireTrustedOrigin, requireAdmin, async (req, res) => {
  let data_ = req.body;
  let db_sql = await sql("insert into Products (category_id, title, description, price, date, imgs, options, active, code) values (?, ?, ?, ?, ?, ?, ?, ?, ?)", [req.body.category_id, req.body.title, req.body.description, req.body.price, req.body.date, JSON.stringify(req.body.imgs), JSON.stringify(req.body.options), req.body.active, req.body.code]);
  if (!db_sql) {
    return res.sendStatus(500);
  }
  data_.registrations = [];
  data_.id = db_sql.insertId;
  Product_Class.new_Product(data_);
  res.send({ id: db_sql.insertId });
});
apiRouter.post("/postEdit", requireTrustedOrigin, requireAdmin, async (req, res) => {
  const data_ = req.body;
  const updateResult = await sql_with_transaction(async (connection) => {
    const [products] = await connection.query(
      "SELECT id, registrations FROM Products WHERE id = ? FOR UPDATE",
      [data_.id]
    );
    if (products.length === 0) {
      return { status: "not_found" };
    }

    const storedRegistrations = products[0].registrations;
    const registrations =
      typeof storedRegistrations === "string"
        ? JSON.parse(storedRegistrations)
        : storedRegistrations;
    if (!Array.isArray(registrations)) {
      throw new Error("Product registrations are invalid");
    }

    await connection.query(
      "UPDATE Products SET category_id = ?, title = ?, description = ?, price = ?, imgs = ?, options = ?, active = ?, code = ? WHERE id = ?",
      [
        data_.category_id,
        data_.title,
        data_.description,
        data_.price,
        JSON.stringify(data_.imgs),
        JSON.stringify(data_.options),
        data_.active,
        data_.code,
        data_.id,
      ]
    );
    return { status: "updated", registrations };
  });

  if (updateResult === undefined) {
    return res.sendStatus(500);
  }
  if (updateResult.status === "not_found") {
    return res.sendStatus(404);
  }

  const cacheData = {
    ...data_,
    registrations: updateResult.registrations,
  };
  const cacheUpdated = await Product_Class.setAllData(data_.id, cacheData);
  if (!cacheUpdated) {
    return res.sendStatus(500);
  }
  return res.send({ id: data_.id });
});
apiRouter.get("/deletePost", requireTrustedOrigin, requireAdmin, async (req, res) => {
  const result = await Product_Class.remove(req.query.id);
  if (result === null) {
    return res.sendStatus(404);
  }
  if (result === false) {
    return res.sendStatus(500);
  }
  return res.send(true);
});

apiRouter.get("/changeStatusPost", requireTrustedOrigin, requireAdmin, async (req, res) => {
  if (req.query.status !== "true" && req.query.status !== "false") {
    return res.sendStatus(400);
  }
  const updated = await Product_Class.changeStatus(
    req.query.id,
    req.query.status === "true"
  );
  if (updated === null) {
    return res.sendStatus(404);
  }
  if (updated === false) {
    return res.sendStatus(500);
  }
  return res.send({ res: true });
});

apiRouter.get("/registerTime", async (req, res) => {
  const RG_ST = await Settings.get("RegisterTime");
  if (!RG_ST) {
    return res.sendStatus(500);
  }
  let Time = Date.now();
  if (RG_ST.start <= Time && RG_ST.end >= Time) {
    res.send(true);
  } else {
    res.send(false);
  }
});
apiRouter.get("/getRegisterTime", requireAdmin, async (req, res) => {
  const RG_ST = await Settings.get("RegisterTime");
  if (!RG_ST) {
    return res.sendStatus(500);
  }
  res.send(RG_ST);
});
apiRouter.get("/setRegisterTime_End", requireTrustedOrigin, requireAdmin, async (req, res) => {
  const time = Number(req.query.Time);
  if (!Number.isFinite(time) || time < 0) {
    return res.sendStatus(400);
  }
  const result = await Settings.updateRegisterTime("end", time);
  if (result === undefined || result?.status === "not_found") {
    return res.sendStatus(500);
  }
  if (result.status === "invalid") {
    return res.sendStatus(400);
  }
  return res.send(result.value);
});
apiRouter.get("/setRegisterTime_Start", requireTrustedOrigin, requireAdmin, async (req, res) => {
  const time = Number(req.query.Time);
  if (!Number.isFinite(time) || time < 0) {
    return res.sendStatus(400);
  }
  const result = await Settings.updateRegisterTime("start", time);
  if (result === undefined || result?.status === "not_found") {
    return res.sendStatus(500);
  }
  if (result.status === "invalid") {
    return res.sendStatus(400);
  }
  return res.send(result.value);
});

apiRouter.get("/getAllUsers", requireAdmin, async (req, res) => {
  const users = await sql_arr(
    "select id,username,email,acl,profile,firstname,lastname,phonenumber,ldp,firstLogin,lastLogin from Users"
  );
  if (users === undefined) {
    return res.sendStatus(500);
  }
  return res.send(users);
});

apiRouter.get("/RunMozaiede", requireTrustedOrigin, requireAdmin, async (req, res) => {
  if (auctionRunInProgress) {
    return res.sendStatus(409);
  }
  auctionRunInProgress = true;

  try {
    const productIds = [...new Set(Product_data.map((product) => product.id))];
    for (const productId of productIds) {
      const auctionResult = await sql_with_transaction(async (connection) => {
        const [products] = await connection.query(
          "SELECT id, registrations FROM Products WHERE id = ? FOR UPDATE",
          [productId]
        );
        if (products.length === 0) {
          return { status: "missing" };
        }

        const storedRegistrations = products[0].registrations;
        const currentRegistrations =
          typeof storedRegistrations === "string"
            ? JSON.parse(storedRegistrations)
            : storedRegistrations;
        if (!Array.isArray(currentRegistrations)) {
          throw new Error(
            `Product registrations are invalid for product ${productId}`
          );
        }

        const [suggestions] = await connection.query(
          "SELECT User_id, Price FROM Suggestions WHERE Product_id = ?",
          [productId]
        );
        suggestions.sort((a, b) => b.Price - a.Price);

        let updatedRegistrations = currentRegistrations;
        for (const suggestion of suggestions.slice(0, 4)) {
          if (
            updatedRegistrations.length < 4 &&
            !updatedRegistrations.find((registration) => registration.id == suggestion.User_id)
          ) {
            updatedRegistrations = [
              ...updatedRegistrations,
              { id: suggestion.User_id, price: suggestion.Price },
            ];
          }
        }

        if (updatedRegistrations.length !== currentRegistrations.length) {
          const [writeResult] = await connection.query(
            "UPDATE Products SET registrations = ? WHERE id = ?",
            [JSON.stringify(updatedRegistrations), productId]
          );
          if (writeResult.affectedRows !== 1) {
            throw new Error(
              `Auction registration persistence failed for product ${productId}`
            );
          }
        }

        return {
          status: "processed",
          registrations: updatedRegistrations,
        };
      });

      if (auctionResult === undefined) {
        throw new Error(
          `Auction transaction failed for product ${productId}`
        );
      }
      if (auctionResult.status === "processed") {
        const cachedProduct = Product_data.find(
          (product) => product.id == productId
        );
        if (cachedProduct) {
          cachedProduct.registrations = auctionResult.registrations;
        }
      }
    }

    res.send([true]);
  } catch (error) {
    console.error("Auction processing failed:", error);
    return res.status(500).send([false]);
  } finally {
    auctionRunInProgress = false;
  }
});

apiRouter.get("/count_product_register", async (req, res) => {
  const result = await sql("select count(*) from Suggestions where Product_id = ?", [req.query.productid]);
  if (result === undefined) {
    return res.sendStatus(500);
  }
  return res.send({ count: result["count(*)"] });
});

apiRouter.get("/getRegisters", async (req, res) => {
  let ress = await sql_arr("select * from Suggestions where Product_id = ?", [req.query.id]);
  if (!ress) {
    return res.sendStatus(500);
  }
  let ress_ = ress.sort((a, b) => b.Price - a.Price);
  res.send(ress_);
});
