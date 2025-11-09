from flask import Flask, request, jsonify
from flask_cors import CORS
import json
import os
import csv
import requests
from datetime import datetime
from pathlib import Path
import shutil

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

# Data sources folder - will be cleared on startup
DATA_SOURCES_FOLDER = Path('data_sources')

# Store visualizations in memory (you can replace this with a database)
visualizations = []
data_sources = []

def init_data_sources_folder():
    """Initialize/clear the data sources folder"""
    if DATA_SOURCES_FOLDER.exists():
        shutil.rmtree(DATA_SOURCES_FOLDER)
    DATA_SOURCES_FOLDER.mkdir(exist_ok=True)
    print(f"Data sources folder initialized at: {DATA_SOURCES_FOLDER.absolute()}")

# Initialize folder on startup
init_data_sources_folder()

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({'status': 'ok', 'timestamp': datetime.now().isoformat()})

@app.route('/api/chat', methods=['POST'])
def process_chat():
    """Process chat messages from the AI Visualization Assistant"""
    try:
        data = request.json
        user_message = data.get('message', '')
        
        if not user_message:
            return jsonify({'error': 'No message provided'}), 400
        
        # Read all data sources into context
        data_sources_content = read_all_data_sources()
        
        # Process the message and determine visualization type
        visualization_type = determine_visualization_type(user_message)
        
        # Generate AI response with data sources context
        response = generate_ai_response(user_message, visualization_type, data_sources_content)
        
        # Create visualization if requested
        visualization = None
        if visualization_type:
            visualization = create_visualization(user_message, visualization_type)
            visualizations.append(visualization)
        
        return jsonify({
            'response': response,
            'visualization': visualization,
            'data_sources_available': len(list(DATA_SOURCES_FOLDER.glob('*.csv'))) > 0,
            'timestamp': datetime.now().isoformat()
        })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/visualizations', methods=['GET'])
def get_visualizations():
    """Get all visualizations"""
    return jsonify({'visualizations': visualizations})

@app.route('/api/visualizations/<int:viz_id>', methods=['GET'])
def get_visualization(viz_id):
    """Get a specific visualization"""
    viz = next((v for v in visualizations if v['id'] == viz_id), None)
    if viz:
        return jsonify(viz)
    return jsonify({'error': 'Visualization not found'}), 404

@app.route('/api/visualizations/<int:viz_id>', methods=['DELETE'])
def delete_visualization(viz_id):
    """Delete a visualization"""
    global visualizations
    visualizations = [v for v in visualizations if v['id'] != viz_id]
    return jsonify({'success': True})

@app.route('/api/data-sources', methods=['POST'])
def add_data_source():
    """Add a new data source"""
    try:
        data = request.json
        source_type = data.get('type')
        
        # Handle Google Form Responses
        if source_type == 'google-form-responses':
            google_form_link = data.get('source')
            if not google_form_link:
                return jsonify({'error': 'No Google Form link provided'}), 400
            
            # Download the Google Sheet as CSV
            success, filename = download_google_sheet_as_csv(google_form_link)
            if not success:
                return jsonify({'error': 'Failed to download Google Sheet. Make sure the link is accessible.'}), 400
            
            source = {
                'id': len(data_sources) + 1,
                'type': source_type,
                'description': data.get('description', 'Google Form Responses'),
                'source': google_form_link,
                'filename': filename,
                'timestamp': datetime.now().isoformat()
            }
        else:
            # Other data source types
            source = {
                'id': len(data_sources) + 1,
                'type': source_type,
                'description': data.get('description'),
                'source': data.get('source'),
                'timestamp': datetime.now().isoformat()
            }
        
        data_sources.append(source)
        return jsonify(source), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/data-sources', methods=['GET'])
def get_data_sources():
    """Get all data sources"""
    return jsonify({'data_sources': data_sources})

def determine_visualization_type(message):
    """Determine what type of visualization the user wants"""
    message_lower = message.lower()
    
    if any(word in message_lower for word in ['graph', 'chart', 'plot', 'line', 'bar', 'pie', 'scatter']):
        return 'graph'
    elif any(word in message_lower for word in ['calculate', 'compute', 'sum', 'average', 'mean', 'total']):
        return 'calculation'
    elif any(word in message_lower for word in ['excel', 'spreadsheet', 'table', 'sheet']):
        return 'excel'
    
    return None

def read_all_data_sources():
    """Read all CSV files in the data sources folder and combine their content"""
    all_content = []
    
    csv_files = list(DATA_SOURCES_FOLDER.glob('*.csv'))
    
    if not csv_files:
        return ""
    
    for csv_file in csv_files:
        try:
            with open(csv_file, 'r', encoding='utf-8') as f:
                content = f.read()
                all_content.append(f"=== Data from {csv_file.name} ===\n{content}\n")
        except Exception as e:
            print(f"Error reading {csv_file}: {e}")
    
    return "\n".join(all_content)

def download_google_sheet_as_csv(google_link):
    """Download a Google Sheet as CSV and save to data sources folder"""
    try:
        # Convert Google Sheets URL to export format
        # Handle different Google Sheets URL formats
        if '/edit' in google_link:
            # Extract the sheet ID from the URL
            sheet_id = google_link.split('/d/')[1].split('/')[0]
        elif 'spreadsheets/d/' in google_link:
            sheet_id = google_link.split('/d/')[1].split('/')[0]
        else:
            # Try to use the link as-is if it's already an export link
            sheet_id = google_link
        
        # Create export URL
        export_url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv"
        
        # Download the CSV
        response = requests.get(export_url, timeout=10)
        response.raise_for_status()
        
        # Generate filename
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"google_form_{timestamp}.csv"
        filepath = DATA_SOURCES_FOLDER / filename
        
        # Save to file
        with open(filepath, 'wb') as f:
            f.write(response.content)
        
        print(f"Downloaded Google Sheet to: {filepath}")
        return True, filename
        
    except Exception as e:
        print(f"Error downloading Google Sheet: {e}")
        return False, None

def generate_ai_response(message, viz_type, data_sources_content=""):
    """Generate an AI response based on the message and visualization type"""
    # Add context about available data sources
    context_prefix = ""
    if data_sources_content:
        context_prefix = f"I have access to the following data sources:\n\n{data_sources_content[:500]}...\n\n"
    
    if viz_type == 'graph':
        return f"{context_prefix}I've created a graph visualization based on your request: '{message}'. The graph has been added to your visualizations table."
    elif viz_type == 'calculation':
        return f"{context_prefix}I've performed the calculation you requested: '{message}'. The results are available in your visualizations."
    elif viz_type == 'excel':
        return f"{context_prefix}I've created an Excel sheet based on your request: '{message}'. You can view it in your visualizations table."
    else:
        if data_sources_content:
            return f"{context_prefix}I understand you want: '{message}'. I can help you analyze the data from your sources. Would you like a graph, calculation, or Excel sheet?"
        else:
            return f"I understand you want: '{message}'. Could you please specify if you'd like a graph, calculation, or Excel sheet?"

def create_visualization(description, viz_type):
    """Create a visualization object"""
    return {
        'id': len(visualizations) + 1,
        'description': description,
        'type': viz_type,
        'timestamp': datetime.now().isoformat(),
        'data': generate_sample_data(viz_type)
    }

def generate_sample_data(viz_type):
    """Generate sample data based on visualization type"""
    if viz_type == 'graph':
        return {
            'labels': ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
            'values': [12, 19, 8, 15, 22]
        }
    elif viz_type == 'calculation':
        return {
            'result': 42,
            'formula': 'SUM(A1:A10)',
            'details': 'Sample calculation result'
        }
    elif viz_type == 'excel':
        return {
            'rows': 10,
            'columns': 5,
            'preview': [
                ['Header 1', 'Header 2', 'Header 3', 'Header 4', 'Header 5'],
                ['Data 1', 'Data 2', 'Data 3', 'Data 4', 'Data 5']
            ]
        }
    return {}

if __name__ == '__main__':
    print("Starting AI Visualization Server...")
    print("Server running on http://localhost:5000")
    app.run(debug=True, port=6001, host='0.0.0.0')
