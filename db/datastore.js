import { sql, sql_arr, sql_transaction, sql_with_transaction } from "./mysql.js";
export var Category_data = [];
export var Product_data = [];
export var Setting = [];
export var users = {};
async function start() {
  let Category_data_ = await sql_arr(`select * from Category`);
  if (!Array.isArray(Category_data_)) {
    throw new Error("Category datastore query failed");
  }
  const categoryById = new Map();
  Category_data_.forEach((element) => {
    element.child = [];
    if (element.parent == 0) {
      element.count = 5;
    }
    categoryById.set(element.id, element);
    Category_data.push(element);
  });
  Category_data_.forEach((element) => {
    if (element.parent != 0) {
      const parent = categoryById.get(element.parent);
      if (parent) {
        parent.child.push(element);
      } else {
        console.warn(
          "Category hierarchy orphan detected:",
          element.id,
          element.parent
        );
      }
    }
  });
  let Product_data_ = await sql_arr(`select * from Products`);
  if (!Array.isArray(Product_data_)) {
    throw new Error("Product datastore query failed");
  }
  Product_data_.forEach((element) => {
    element.registrations = JSON.parse(element.registrations);
    element.imgs = JSON.parse(element.imgs);
    element.options = JSON.parse(element.options);
    Product_data.push(element);
  });

  let Setting_ = await sql_arr(`select * from Settings`);
  if (!Array.isArray(Setting_)) {
    throw new Error("Settings datastore query failed");
  }
  Setting_.forEach((element) => {
    element.value = JSON.parse(element.value);
    Setting.push(element);
  });
}
export const datastoreReady = start();

export class Users {
  static new_id = () => {};
}

export class Settings {
  static get = async (name) => {
    for (let i = 0; i < Setting.length; i++) {
      if (Setting[i].name == name) {
        return Setting[i].value;
      }
    }
  };
  static set = async (name, value) => {
    for (let i = 0; i < Setting.length; i++) {
      if (Setting[i].name == name) {
        const result = await sql("update Settings set value = ? where id = ?", [JSON.stringify(value), Setting[i].id]);
        if (!result) {
          return undefined;
        }
        Setting[i].value = value;
        return Setting[i].value;
      }
    }
  };

  static updateRegisterTime = async (field, time) => {
    if (field !== "start" && field !== "end") {
      return { status: "invalid" };
    }

    const updateResult = await sql_with_transaction(async (connection) => {
      const [settings] = await connection.query(
        "SELECT id, value FROM Settings WHERE name = ? FOR UPDATE",
        ["RegisterTime"]
      );
      if (settings.length === 0) {
        return { status: "not_found" };
      }

      const storedValue =
        typeof settings[0].value === "string"
          ? JSON.parse(settings[0].value)
          : settings[0].value;
      if (
        !storedValue ||
        typeof storedValue !== "object" ||
        Array.isArray(storedValue)
      ) {
        throw new Error("RegisterTime setting is invalid");
      }

      const currentStart = Number(storedValue.start);
      const currentEnd = Number(storedValue.end);
      if (
        (field === "start" &&
          Number.isFinite(currentEnd) &&
          time > currentEnd) ||
        (field === "end" &&
          Number.isFinite(currentStart) &&
          time < currentStart)
      ) {
        return { status: "invalid" };
      }

      const nextValue = { ...storedValue, [field]: time };
      await connection.query(
        "UPDATE Settings SET value = ? WHERE id = ?",
        [JSON.stringify(nextValue), settings[0].id]
      );
      return {
        status: "updated",
        id: settings[0].id,
        value: nextValue,
      };
    });

    if (updateResult?.status === "updated") {
      const cachedSetting = Setting.find(
        (setting) => setting.id == updateResult.id
      );
      if (cachedSetting) {
        cachedSetting.value = updateResult.value;
      } else {
        Setting.push({
          id: updateResult.id,
          name: "RegisterTime",
          value: updateResult.value,
        });
      }
    }
    return updateResult;
  };
}

export class Product_Class {
  static new_Product = async (data) => {
    Product_data.push(data);
  };
  static setAllData = async (id, data) => {
    for (let i = 0; i < Product_data.length; i++) {
      if (Product_data[i].id == id) {
        Product_data[i] = data;
        return true;
      }
    }
    Product_data.push(data);
    return true;
  };
  static getAllProducts = async () => {
    return Product_data;
  };

  static getProduct = async (id) => {
    for (let i = 0; i < Product_data.length; i++) {
      if (Product_data[i].id == id) {
        return await Product_data[i];
      }
    }
  };

  static changeStatus = async (id, state) => {
    const cachedProduct = Product_data.find((product) => product.id == id);
    if (!cachedProduct) {
      return null;
    }

    const updateResult = await sql_with_transaction(async (connection) => {
      const [products] = await connection.query(
        "SELECT id FROM Products WHERE id = ? FOR UPDATE",
        [id]
      );
      if (products.length === 0) {
        return "not_found";
      }

      await connection.query(
        "UPDATE Products SET active = ? WHERE id = ?",
        [state, id]
      );
      return "updated";
    });

    if (updateResult === undefined) {
      return false;
    }
    if (updateResult === "not_found") {
      return null;
    }

    const currentCachedProduct = Product_data.find(
      (product) => product.id == id
    );
    if (currentCachedProduct) {
      currentCachedProduct.active = state;
    }
    return true;
  };

  static remove = async (id) => {
    for (const element of Product_data) {
      if (element.id == id) {
        const results = await sql_transaction([
          {
            sql_command: "SELECT id FROM Products WHERE id = ? FOR UPDATE",
            params: [id],
          },
          {
            sql_command: "DELETE FROM Suggestions WHERE Product_id = ?",
            params: [id],
          },
          {
            sql_command: "DELETE FROM Products WHERE id = ?",
            params: [id],
          },
        ]);
        if (!results) {
          return false;
        }

        const productDeleteResult = results[2];
        const index = Product_data.indexOf(element);
        if (index !== -1) {
          Product_data.splice(index, 1);
        }
        if (productDeleteResult.affectedRows === 0) {
          return null;
        }
        return true;
      }
    }
    return null;
  };
}
