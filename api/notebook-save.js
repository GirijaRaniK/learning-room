const sql = require("./db");

module.exports = async function handler(req, res) {
  try {
    if (req.method !== "POST") {
      return res.status(405).json({
        success: false,
        message: "Method not allowed",
      });
    }

    // -----------------------------------------
    // Read session cookie
    // -----------------------------------------

    const cookieHeader = req.headers.cookie || "";

    const cookies = {};

    cookieHeader.split(";").forEach((cookie) => {
      const [name, ...valueParts] = cookie.trim().split("=");

      if (name) {
        cookies[name] = valueParts.join("=");
      }
    });

    const sessionToken = cookies.learningroom_session;

    if (!sessionToken) {
      return res.status(401).json({
        success: false,
        message: "Please login first.",
      });
    }

    // -----------------------------------------
    // Validate logged-in customer
    // -----------------------------------------

    const sessions = await sql`
      SELECT
        s.customer_id,
        s.expires_at
      FROM sessions s
      WHERE s.session_token = ${sessionToken}
        AND s.expires_at > NOW()
      LIMIT 1
    `;

    if (sessions.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Session expired or invalid.",
      });
    }

    const userId = sessions[0].customer_id;

    // -----------------------------------------
    // Read request body
    // -----------------------------------------

    const {
      notebookCode,
      pageNumber,
      imageUrl,
    } = req.body || {};

    if (!notebookCode) {
      return res.status(400).json({
        success: false,
        message: "Notebook code is required.",
      });
    }

    if (!imageUrl) {
      return res.status(400).json({
        success: false,
        message: "Image URL is required.",
      });
    }

    // -----------------------------------------
    // Find notebook
    // -----------------------------------------

    const notebooks = await sql`
      SELECT id, notebook_code, user_id
      FROM notebooks
      WHERE notebook_code = ${notebookCode}
      LIMIT 1
    `;

    if (notebooks.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Notebook not found.",
      });
    }

    const notebook = notebooks[0];

    // -----------------------------------------
    // Associate notebook with customer
    // -----------------------------------------

    if (
      notebook.user_id !== null &&
      notebook.user_id !== userId
    ) {
      return res.status(403).json({
        success: false,
        message: "This notebook belongs to another account.",
      });
    }

    if (notebook.user_id === null) {
      await sql`
        UPDATE notebooks
        SET user_id = ${userId}
        WHERE id = ${notebook.id}
      `;
    }

    // -----------------------------------------
    // Save notebook page
    // -----------------------------------------

    const notes = await sql`
      INSERT INTO notebook_notes (
        user_id,
        notebook_id,
        page_number,
        note_text,
        image_url
      )
      VALUES (
        ${userId},
        ${notebook.id},
        ${pageNumber || null},
        ${null},
        ${imageUrl}
      )
      RETURNING
        id,
        user_id,
        notebook_id,
        page_number,
        note_text,
        image_url,
        scanned_at
    `;

    return res.status(201).json({
      success: true,
      message: "Notebook page saved successfully.",
      note: notes[0],
    });

  } catch (error) {

    console.error(
      "Notebook save API error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to save notebook page.",
    });
  }
};