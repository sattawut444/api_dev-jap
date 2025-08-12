const pool = require("../../database/index");
const axios = require('axios');
const xml2js = require('xml2js');

const productntaController = {
    getProducs: async (req, res) => {
        try {
           
                const indexid = 199;
                // Create a FormData-like structure for the request
                const formData = new URLSearchParams();
                formData.append('LOGIN_ID', 'account@japanallpass.com');
                formData.append('PASSWORD', 'jap929292jrpass');
                formData.append('DATA', `<REQUEST><TICKET_KIND_NO>${indexid}</TICKET_KIND_NO></REQUEST>`);

                // Make the request using Axios
                const response = await axios.post(
                    'https://jrpass.nta.co.jp/get_ticket_price.aspx',
                    formData.toString(),
                    {
                        headers: {
                            'Content-Type': 'application/x-www-form-urlencoded',
                            'Cookie': 'ASP.NET_SessionId=i51hbrlwltct4sqhxae1fofo', // Adjust as necessary
                        },
                        withCredentials: true,
                    }
                );

                // Parse the XML response to JSON using xml2js
                const parser = new xml2js.Parser({ explicitArray: false, trim: true });

                parser.parseString(response.data, async (error, result) => {
                    if (error) {
                        return res.status(500).json({ error: 'Error parsing XML', details: error });
                    }

                    // Extract ticket data
                    const ticketData = result.RESPONSE.TICKET;
                    const ticketArray = Array.isArray(ticketData) ? ticketData : [ticketData];
                    const currentDate = new Date();


                    // Use an asynchronous function to handle the insertion
                    try {
                        for (const ticket of ticketArray) {
                            const query = `INSERT INTO nta_plans (id_index, days, ordinary_ad, ordinary_ch, green_ad, green_ch, period_start, period_end, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
                            const params = [
                                indexid,
                                ticket.DAYS,
                                ticket.ORDINARY_AD,
                                ticket.ORDINARY_CH,
                                ticket.GREEN_AD,
                                ticket.GREEN_CH,
                                ticket.PERIOD_START,
                                ticket.PERIOD_END,
                                currentDate,
                                currentDate
                            ];

                            // Execute the query using the database connection pool
                            await pool.query(query, params);
                        }

                        // Once all inserts are done, send the JSON response or success message
                        res.json({ message: 'Tickets successfully inserted', tickets: ticketArray });

                    } catch (dbError) {
                        console.error('Error inserting into database:', dbError);
                        return res.status(500).json({ error: 'Database insertion error' });
                    }
                });
           
        } catch (error) {
            console.error('Error executing request:', error);
            res.status(500).json({ error: 'Internal server error' });
        }
    }
}


module.exports = productntaController;
