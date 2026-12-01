const sql = require("./db");

module.exports = async function handler(req, res) {
  try {

    // =====================================================
    // Read session cookie
    // =====================================================

    const cookieHeader =
      req.headers.cookie || "";

    const cookies = {};

    cookieHeader
      .split(";")
      .forEach((cookie) => {

        const [name, ...valueParts] =
          cookie.trim().split("=");

        if (name) {
          cookies[name] =
            valueParts.join("=");
        }

      });


    const sessionToken =
      cookies.learningroom_session;


    // =====================================================
    // Validate session
    // =====================================================

    if (!sessionToken) {

      return res.status(401).json({
        success: false,
        message: "Please login first."
      });

    }


    const sessions = await sql`
      SELECT
        s.customer_id,
        c.name,
        c.email,
        c.phone
      FROM sessions s
      INNER JOIN customers c
        ON c.id = s.customer_id
      WHERE s.session_token = ${sessionToken}
        AND s.expires_at > NOW()
      LIMIT 1
    `;


    if (sessions.length === 0) {

      return res.status(401).json({
        success: false,
        message: "Session expired or invalid."
      });

    }


    const userId =
      sessions[0].customer_id;


    // =====================================================
    // GET
    // =====================================================

    if (req.method === "GET") {

      const noteId =
        req.query?.id;


      // ---------------------------------------------------
      // GET ONE NOTE
      // /api/notes?id=1
      // ---------------------------------------------------

      if (noteId) {

        const notes = await sql`
          SELECT
            id,
            title,
            created_at,
            updated_at
          FROM user_notes
          WHERE id = ${noteId}
            AND user_id = ${userId}
          LIMIT 1
        `;


        if (notes.length === 0) {

          return res.status(404).json({
            success: false,
            message: "Note not found."
          });

        }


        const pages = await sql`
          SELECT
            id,
            note_id,
            page_number,
            image_url,
            ocr_text,
            created_at,
            updated_at
          FROM note_pages
          WHERE note_id = ${noteId}
            AND user_id = ${userId}
          ORDER BY
            page_number ASC,
            id ASC
        `;


        return res.status(200).json({
          success: true,
          note: notes[0],
          pages: pages
        });

      }


      // ---------------------------------------------------
      // GET ALL NOTES
      // ---------------------------------------------------

      const notes = await sql`
        SELECT
          n.id,
          n.title,
          n.created_at,
          n.updated_at,
          COUNT(p.id)::INTEGER AS page_count
        FROM user_notes n
        LEFT JOIN note_pages p
          ON p.note_id = n.id
          AND p.user_id = n.user_id
        WHERE n.user_id = ${userId}
        GROUP BY
          n.id,
          n.title,
          n.created_at,
          n.updated_at
        ORDER BY
          n.updated_at DESC,
          n.id DESC
      `;


      return res.status(200).json({
        success: true,
        notes: notes
      });

    }


    // =====================================================
    // POST
    // Create new note
    // =====================================================

    if (req.method === "POST") {

      const title =
        req.body?.title;


      if (
        typeof title !== "string" ||
        !title.trim()
      ) {

        return res.status(400).json({
          success: false,
          message: "Note title is required."
        });

      }


      const cleanTitle =
        title.trim();


      if (cleanTitle.length > 255) {

        return res.status(400).json({
          success: false,
          message:
            "Note title must be 255 characters or less."
        });

      }


      const newNotes = await sql`
        INSERT INTO user_notes
          (
            user_id,
            title
          )
        VALUES
          (
            ${userId},
            ${cleanTitle}
          )
        RETURNING
          id,
          title,
          created_at,
          updated_at
      `;


      return res.status(201).json({
        success: true,
        message: "Note created successfully.",
        note: newNotes[0]
      });

    }


    // =====================================================
    // Unsupported method
    // =====================================================

    return res.status(405).json({
      success: false,
      message: "Method not allowed."
    });


  } catch (error) {

    console.error(
      "Notes API error:",
      error
    );


    return res.status(500).json({
      success: false,
      message:
        "Unable to process notes request."
    });

  }
};