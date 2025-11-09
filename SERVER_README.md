# PM Portal - AI Visualization Server

A Python Flask server that powers the AI Visualization Assistant with Azure OpenAI integration, data source management, and MySQL database connectivity.

## Setup

1. Install Python dependencies:
```bash
pip install -r requirements.txt
```

2. Configure environment variables:
   - Copy `.env.example` to `.env` (or use the existing `.env` file)
   - Update MySQL credentials if needed
   - Azure OpenAI credentials are pre-configured

3. Make sure MySQL is running with the configured credentials

## Environment Variables

The `.env` file contains:

### MySQL Configuration
- `MYSQL_HOST`: MySQL server host (default: localhost)
- `MYSQL_USER`: MySQL username (default: root)
- `MYSQL_PASSWORD`: MySQL password

### Azure OpenAI Configuration
- `LLM_PROVIDER`: LLM provider (azure)
- `AZURE_OPENAI_API_KEY`: Your Azure OpenAI API key
- `AZURE_OPENAI_ENDPOINT`: Azure OpenAI endpoint URL
- `AZURE_OPENAI_DEPLOYMENT`: Deployment name (gpt-4.1-mini-chat)
- `AZURE_OPENAI_API_VERSION`: API version

## Running the Server

Start the server with:
```bash
python server.py
```

The server will run on `http://localhost:6001`

**Note:** The `data_sources` folder is cleared on each server restart.

## Features

- **Azure OpenAI Integration**: Uses GPT-4 for intelligent chat responses
- **Context-Aware AI**: Automatically includes database schemas and data sources in LLM context
- **MySQL Database Integration**: Connect to databases and select tables for analysis
- **Database Schema in Chat**: Selected table schemas are automatically included in AI chat context
- **Automatic Google Sheets Download**: Downloads Google Form responses as CSV files
- **Data Sources Integration**: All CSV files are read and provided as context to the AI
- **Automatic visualization type detection** (graph, calculation, excel)
- **CORS enabled** for frontend integration
- **RESTful API design**

## API Endpoints

### Health Check
- **GET** `/api/health` - Check if server is running

### Chat (AI-Powered)
- **POST** `/api/chat` - Process chat messages with Azure OpenAI
  - Body: `{ "message": "your message here" }`
  - Returns: AI-generated response with full context awareness
  - The AI has access to:
    - All data in the `data_sources` folder
    - Selected database table schemas
    - User's conversation history
  - Automatically detects visualization intent and creates visualizations

### Visualizations
- **GET** `/api/visualizations` - Get all visualizations
- **GET** `/api/visualizations/:id` - Get specific visualization
- **DELETE** `/api/visualizations/:id` - Delete a visualization

### Data Sources
- **POST** `/api/data-sources` - Add a new data source
  - For Google Form responses: automatically downloads the sheet as CSV
  - Body: `{ "type": "google-form-responses", "source": "google_sheet_url", "description": "..." }`
- **GET** `/api/data-sources` - Get all data sources

### Database Operations
- **GET** `/api/databases` - Get list of all available databases
- **GET** `/api/databases/:database_name/tables` - Get list of tables in a specific database
- **POST** `/api/tables/select` - Select tables to include in chat context
  - Body: `{ "database": "database_name", "tables": ["table1", "table2"] }`
  - Returns: Schema information for selected tables

## Database Integration

### Configuration
MySQL connection uses:
- Host: localhost
- Username: root
- Password: chiragchirag

### How it Works
1. User selects "Connect to Database" from the UI
2. Server fetches list of available databases (excluding system databases)
3. User selects a database
4. Server fetches list of tables in that database
5. User selects one or more tables
6. Server retrieves and stores schema information (columns, types, keys)
7. Schema information is included in all subsequent chat responses

### Schema Information Included
For each selected table:
- Database name
- Table name
- Column names and types
- Primary keys
- NOT NULL constraints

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
