# PM Portal - AI Visualization Server

A simple Python Flask server that powers the AI Visualization Assistant with data source integration.

## Setup

1. Install Python dependencies:
```bash
pip install -r requirements.txt
```

## Running the Server

Start the server with:
```bash
python server.py
```

The server will run on `http://localhost:6001`

**Note:** The `data_sources` folder is cleared on each server restart.

## Features

- **Automatic Google Sheets Download**: When a Google Form link is provided, the server automatically downloads the responses as a CSV file
- **Data Sources Integration**: All CSV files in the `data_sources` folder are read and provided as context to the AI chat
- **Automatic detection of visualization type** (graph, calculation, excel)
- **CORS enabled** for frontend integration
- **Sample data generation**
- **RESTful API design**

## API Endpoints

### Health Check
- **GET** `/api/health` - Check if server is running

### Chat
- **POST** `/api/chat` - Process chat messages from AI assistant
  - Body: `{ "message": "your message here" }`
  - Returns: AI response with data sources context and visualization (if applicable)
  - The AI has access to all data in the `data_sources` folder

### Visualizations
- **GET** `/api/visualizations` - Get all visualizations
- **GET** `/api/visualizations/:id` - Get specific visualization
- **DELETE** `/api/visualizations/:id` - Delete a visualization

### Data Sources
- **POST** `/api/data-sources` - Add a new data source
  - For Google Form responses: automatically downloads the sheet as CSV
  - Body: `{ "type": "google-form-responses", "source": "google_sheet_url", "description": "..." }`
- **GET** `/api/data-sources` - Get all data sources

## Data Sources Folder

The `data_sources` folder stores CSV files downloaded from Google Sheets and other data sources. This folder is:
- Created automatically on server startup
- **Cleared on every server restart**
- Used to provide context to the AI chat assistant

## Google Sheets Integration

To link Google Form responses:
1. Share your Google Sheet with "Anyone with the link can view"
2. Copy the sheet URL
3. Use the "Google Form Responses" option in the UI
4. The server will download the sheet as CSV into the `data_sources` folder
5. The AI chat will have access to this data for analysis and visualizations
