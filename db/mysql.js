import { createPool } from "mysql2";
import dotenv from "dotenv";
dotenv.config();
// create the connection to database
const pool_Main = createPool({
  host: process.env.Host_MYSQL,
  user: process.env.Username_MYSQL,
  password: process.env.Password_MYSQL,
  database: process.env.Database_MYSQL_Main,
  port: process.env.Port_MYSQL,
});
export async function sql(sql_command, params = []) {
  try {
    const [rows_Main, fields_Main] = await pool_Main.promise().query(
      sql_command,
      params
    );
    if (rows_Main.length <= 1) {
      return rows_Main[0];
    } else {
      return rows_Main;
    }
  } catch (error) {
    console.error("Database query failed");
  }
}

export async function sql_arr(sql_command, params = []) {
  try {
    const [rows_Main, fields_Main] = await pool_Main.promise().query(sql_command, params);
    return rows_Main;
  } catch (error) {
    console.error("Database query failed");
  }
}

export async function sql_with_transaction(work) {
  if (typeof work !== "function") {
    return undefined;
  }

  let connection;
  try {
    connection = await pool_Main.promise().getConnection();
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Database rollback failed");
      }
    }
    console.error("Database transaction failed");
    return undefined;
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

export async function sql_transaction(statements) {
  let connection;
  try {
    connection = await pool_Main.promise().getConnection();
    await connection.beginTransaction();
    const results = [];
    for (const statement of statements) {
      const [result] = await connection.query(
        statement.sql_command,
        statement.params || []
      );
      results.push(result);
    }
    await connection.commit();
    return results;
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Database rollback failed");
      }
    }
    console.error("Database transaction failed");
    return undefined;
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// // create the connection to database
// const pool_Log = createPool({
//   host: process.env.Host_MYSQL_Log,
//   user: process.env.Username_MYSQL_Log,
//   password: process.env.Password_MYSQL_Log,
//   database: process.env.Database_MYSQL_Log,
//   port: process.env.Port_MYSQL_Log,
// });

// pool_Log.on("connected", () => {
//   console.log("Connection");
// });
// export async function sql_log(sql_command) {
//   try {
//     const [rows_Main, fields_Main] = await pool_Log.promise().query(sql_command);
//     if (rows_Main.length == 1) {
//       return rows_Main[0];
//     } else {
//       return rows_Main;
//     }
//   } catch (error) {
//     logger.addlog.server({
//       locatin: "Server->db-sql_log()",
//       message: error,
//     });
//   }
// }
