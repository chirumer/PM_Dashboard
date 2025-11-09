from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import json
import os
import csv
import requests
from datetime import datetime
from pathlib import Path
import shutil
import mysql.connector
from mysql.connector import Error
from dotenv import load_dotenv
from openai import AzureOpenAI
import matplotlib
matplotlib.use('Agg')  # Use non-interactive backend
import matplotlib.pyplot as plt

# Load environment variables
load_dotenv()

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

# Data sources folder - for user uploads (will be cleared on startup)
DATA_SOURCES_FOLDER = Path('data_sources')

# Downloadable folder - for user downloads (CSV exports, will be cleared on startup)
DOWNLOADABLE_FOLDER = Path('downloadable')

# Store visualizations in memory (you can replace this with a database)
visualizations = []
data_sources = []
selected_tables = []  # Store selected database tables

# MySQL connection configuration
MYSQL_CONFIG = {
    'host': os.getenv('MYSQL_HOST', 'localhost'),
    'user': os.getenv('MYSQL_USER', 'root'),
    'password': os.getenv('MYSQL_PASSWORD', 'chiragchirag')
}

# Azure OpenAI configuration
azure_client = AzureOpenAI(
    api_key=os.getenv('AZURE_OPENAI_API_KEY'),
    api_version=os.getenv('AZURE_OPENAI_API_VERSION'),
    azure_endpoint=os.getenv('AZURE_OPENAI_ENDPOINT')
)
AZURE_DEPLOYMENT = os.getenv('AZURE_OPENAI_DEPLOYMENT')

def init_data_sources_folder():
    """Initialize/clear the data sources folder"""
    if DATA_SOURCES_FOLDER.exists():
        shutil.rmtree(DATA_SOURCES_FOLDER)
    DATA_SOURCES_FOLDER.mkdir(exist_ok=True)
    print(f"Data sources folder initialized at: {DATA_SOURCES_FOLDER.absolute()}")

def init_downloadable_folder():
    """Initialize/clear the downloadable folder"""
    if DOWNLOADABLE_FOLDER.exists():
        shutil.rmtree(DOWNLOADABLE_FOLDER)
    DOWNLOADABLE_FOLDER.mkdir(exist_ok=True)
    print(f"Downloadable folder initialized at: {DOWNLOADABLE_FOLDER.absolute()}")

# Initialize folders on startup
init_data_sources_folder()
init_downloadable_folder()

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({'status': 'ok', 'timestamp': datetime.now().isoformat()})

@app.route('/api/debug', methods=['GET'])
def check_debug():
    """Check if DEBUG mode is enabled"""
    debug_mode = os.getenv('DEBUG', 'false').lower() == 'true'
    return jsonify({'debug': debug_mode})

def generate_feature_slug(subtask_description):
    """Generate a feature slug from subtask description"""
    import re
    slug = subtask_description.lower()
    slug = re.sub(r'[^a-z0-9\s]', '', slug)
    slug = slug.strip()
    slug = re.sub(r'\s+', '_', slug)
    return slug[:50]

def generate_verbose_jira_description(subtask_description):
    """Generate verbose JIRA description with acceptance criteria and telemetry"""
    feature_slug = generate_feature_slug(subtask_description)
    
    # Build comprehensive description using Atlassian Document Format
    description = {
        "type": "doc",
        "version": 1,
        "content": [
            # Header: Description
            {
                "type": "heading",
                "attrs": {"level": 3},
                "content": [{"type": "text", "text": "Description", "marks": [{"type": "strong"}]}]
            },
            {
                "type": "paragraph",
                "content": [
                    {"type": "text", "text": "As a developer, I need to implement the following feature:\n\n"},
                    {"type": "text", "text": subtask_description}
                ]
            },
            {"type": "rule"},
            
            # Acceptance Criteria
            {
                "type": "heading",
                "attrs": {"level": 3},
                "content": [{"type": "text", "text": "Acceptance Criteria", "marks": [{"type": "strong"}]}]
            },
            {
                "type": "orderedList",
                "content": [
                    {
                        "type": "listItem",
                        "content": [{
                            "type": "paragraph",
                            "content": [
                                {"type": "text", "text": "Scenario: User initiates the flow", "marks": [{"type": "strong"}]},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "Given the user is on the entry point page"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": f"When the user starts the {subtask_description.lower()} flow"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": f"Then the {feature_slug}_initiated event is logged with customer_id_hash, device_id, and entry_point"}
                            ]
                        }]
                    },
                    {
                        "type": "listItem",
                        "content": [{
                            "type": "paragraph",
                            "content": [
                                {"type": "text", "text": "Scenario: User confirms consent during the flow", "marks": [{"type": "strong"}]},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "Given the user has initiated the flow"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "When the user checks the consent option and confirms"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": f"Then the {feature_slug}_confirmed event is logged with customer_id_hash, device_id, and consent_checked set to true"}
                            ]
                        }]
                    },
                    {
                        "type": "listItem",
                        "content": [{
                            "type": "paragraph",
                            "content": [
                                {"type": "text", "text": "Scenario: User completes the flow successfully", "marks": [{"type": "strong"}]},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "Given the user has confirmed consent"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "When the user completes the process"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": f"Then the {feature_slug}_succeeded event is logged with customer_id_hash, device_id, and elapsed_ms indicating time taken"}
                            ]
                        }]
                    },
                    {
                        "type": "listItem",
                        "content": [{
                            "type": "paragraph",
                            "content": [
                                {"type": "text", "text": "Scenario: User encounters an error during the flow", "marks": [{"type": "strong"}]},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "Given the user is in the flow"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "When an error occurs"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": f"Then the {feature_slug}_error event is logged with customer_id_hash, device_id, and error_code describing the error"}
                            ]
                        }]
                    },
                    {
                        "type": "listItem",
                        "content": [{
                            "type": "paragraph",
                            "content": [
                                {"type": "text", "text": "Scenario: User does not consent during the flow", "marks": [{"type": "strong"}]},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "Given the user has initiated the flow"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": "When the user declines or does not check consent"},
                                {"type": "hardBreak"},
                                {"type": "text", "text": f"Then the {feature_slug}_confirmed event is logged with consent_checked set to false"}
                            ]
                        }]
                    }
                ]
            },
            {"type": "rule"},
            
            # Telemetry Events
            {
                "type": "heading",
                "attrs": {"level": 3},
                "content": [{"type": "text", "text": "Telemetry Events", "marks": [{"type": "strong"}]}]
            },
            {
                "type": "codeBlock",
                "attrs": {"language": "yaml"},
                "content": [{
                    "type": "text",
                    "text": f"""events:
  - name: {feature_slug}_initiated
    type: initiated
    description: Logged when the user starts the {subtask_description.lower()} flow.
    properties:
      - name: customer_id_hash
        type: string (required)
        description: SHA-256 hash of customer ID
      - name: device_id
        type: string (required)
        description: Device identifier
      - name: entry_point
        type: string (required)
        description: Where user entered this flow

  - name: {feature_slug}_confirmed
    type: confirmed
    description: Logged when the user confirms consent during the {subtask_description.lower()} flow.
    properties:
      - name: customer_id_hash
        type: string (required)
        description: SHA-256 hash of customer ID
      - name: device_id
        type: string (required)
        description: Device identifier
      - name: consent_checked
        type: boolean (required)
        description: Whether user consent was obtained

  - name: {feature_slug}_succeeded
    type: succeeded
    description: Logged when the user successfully completes the {subtask_description.lower()} flow.
    properties:
      - name: customer_id_hash
        type: string (required)
        description: SHA-256 hash of customer ID
      - name: device_id
        type: string (required)
        description: Device identifier
      - name: elapsed_ms
        type: number (required)
        description: Time taken in milliseconds

  - name: {feature_slug}_error
    type: failed
    description: Logged when an error occurs during the {subtask_description.lower()} flow.
    properties:
      - name: customer_id_hash
        type: string (required)
        description: SHA-256 hash of customer ID
      - name: device_id
        type: string (required)
        description: Device identifier
      - name: error_code
        type: string (required)
        description: Error identifier"""
                }]
            },
            {"type": "rule"},
            
            # Prioritization Metrics
            {
                "type": "heading",
                "attrs": {"level": 3},
                "content": [{"type": "text", "text": "Prioritization Metrics", "marks": [{"type": "strong"}]}]
            },
            {
                "type": "bulletList",
                "content": [
                    {"type": "listItem", "content": [{"type": "paragraph", "content": [
                        {"type": "text", "text": "RICE Score: ", "marks": [{"type": "strong"}]},
                        {"type": "text", "text": "180"}
                    ]}]},
                    {"type": "listItem", "content": [{"type": "paragraph", "content": [
                        {"type": "text", "text": "WSJF Score: ", "marks": [{"type": "strong"}]},
                        {"type": "text", "text": "1.8"}
                    ]}]},
                    {"type": "listItem", "content": [{"type": "paragraph", "content": [
                        {"type": "text", "text": "Effort Estimate: ", "marks": [{"type": "strong"}]},
                        {"type": "text", "text": "5 story points (5 days)"}
                    ]}]},
                    {"type": "listItem", "content": [{"type": "paragraph", "content": [
                        {"type": "text", "text": "OKR: ", "marks": [{"type": "strong"}]},
                        {"type": "text", "text": "improve-retention"}
                    ]}]}
                ]
            },
            {"type": "rule"},
            
            # Links
            {
                "type": "heading",
                "attrs": {"level": 3},
                "content": [{"type": "text", "text": "Links", "marks": [{"type": "strong"}]}]
            },
            {
                "type": "paragraph",
                "content": [{
                    "type": "text",
                    "text": "View in PM Console",
                    "marks": [{
                        "type": "link",
                        "attrs": {"href": f"http://localhost:3000/dashboard/story/{feature_slug}"}
                    }]
                }]
            }
        ]
    }
    
    return description

def markdown_to_adf(markdown_text):
    """Convert markdown text to Atlassian Document Format"""
    lines = markdown_text.strip().split('\n')
    content = []
    i = 0
    in_code_block = False
    code_lines = []
    code_language = ""
    in_list = False
    list_items = []
    
    while i < len(lines):
        line = lines[i]
        
        # Handle code blocks
        if line.startswith('```'):
            if not in_code_block:
                # Start code block
                in_code_block = True
                code_language = line[3:].strip() or "plain"
                code_lines = []
            else:
                # End code block
                in_code_block = False
                content.append({
                    "type": "codeBlock",
                    "attrs": {"language": code_language},
                    "content": [{
                        "type": "text",
                        "text": '\n'.join(code_lines)
                    }]
                })
                code_lines = []
            i += 1
            continue
        
        if in_code_block:
            code_lines.append(line)
            i += 1
            continue
        
        # Handle horizontal rules
        if line.strip() == '---':
            content.append({"type": "rule"})
            i += 1
            continue
        
        # Handle headings
        if line.startswith('## '):
            content.append({
                "type": "heading",
                "attrs": {"level": 2},
                "content": [{"type": "text", "text": line[3:].strip()}]
            })
            i += 1
            continue
        
        # Handle numbered lists
        if line.strip() and line.lstrip().startswith(('1. ', '2. ', '3. ', '4. ', '5. ')):
            if not in_list:
                in_list = True
                list_items = []
            
            # Extract the list item text (after the number)
            item_text = line.lstrip()[3:].strip()
            
            # Check for bold text in item (e.g., **Text**)
            if '**' in item_text:
                parts = []
                text_parts = item_text.split('**')
                for idx, part in enumerate(text_parts):
                    if idx % 2 == 1:  # Odd indices are bold
                        parts.append({"type": "text", "text": part, "marks": [{"type": "strong"}]})
                    elif part:
                        parts.append({"type": "text", "text": part})
                
                list_items.append({
                    "type": "listItem",
                    "content": [{
                        "type": "paragraph",
                        "content": parts
                    }]
                })
            else:
                list_items.append({
                    "type": "listItem",
                    "content": [{
                        "type": "paragraph",
                        "content": [{"type": "text", "text": item_text}]
                    }]
                })
            i += 1
            
            # Check if next line is not a list item
            if i >= len(lines) or not lines[i].lstrip().startswith(('1. ', '2. ', '3. ', '4. ', '5. ', '- ', '  - ')):
                content.append({
                    "type": "orderedList",
                    "content": list_items
                })
                in_list = False
                list_items = []
            continue
        
        # Handle bullet lists (including nested ones)
        if line.strip() and (line.lstrip().startswith('- ') or line.lstrip().startswith('  - ')):
            if not in_list:
                in_list = True
                list_items = []
            
            item_text = line.lstrip()[2:].strip()
            list_items.append({
                "type": "listItem",
                "content": [{
                    "type": "paragraph",
                    "content": [{"type": "text", "text": item_text}]
                }]
            })
            i += 1
            
            # Check if next line is not a list item
            if i >= len(lines) or not lines[i].lstrip().startswith(('- ', '  - ', '1. ', '2. ', '3. ', '4. ', '5. ')):
                content.append({
                    "type": "bulletList",
                    "content": list_items
                })
                in_list = False
                list_items = []
            continue
        
        # Handle regular paragraphs
        if line.strip():
            content.append({
                "type": "paragraph",
                "content": [{"type": "text", "text": line.strip()}]
            })
        
        i += 1
    
    return {
        "type": "doc",
        "version": 1,
        "content": content
    }

@app.route('/api/jira/create-issue', methods=['POST'])
def create_jira_issue():
    """Create a JIRA issue for a subtask"""
    try:
        data = request.json
        task_title = data.get('taskTitle', '')
        subtask_description = data.get('subtaskDescription', '')
        custom_description = data.get('customDescription', None)  # Get custom markdown description
        assigned_team = data.get('assignedTeam', 'data')  # Get assigned team
        team_label = data.get('teamLabel', 'Data Team')  # Get full team label
        priority = data.get('priority', 'Medium')  # Get priority (default to Medium)
        
        if not task_title or not subtask_description:
            return jsonify({'error': 'Task title and subtask description are required'}), 400
        
        # JIRA credentials from environment
        jira_base_url = os.getenv('JIRA_BASE_URL')
        jira_email = os.getenv('JIRA_EMAIL')
        jira_api_token = os.getenv('JIRA_API_TOKEN')
        jira_project_key = os.getenv('JIRA_PROJECT_KEY')
        
        if not all([jira_base_url, jira_email, jira_api_token, jira_project_key]):
            return jsonify({'error': 'JIRA credentials not configured'}), 500
        
        # Create JIRA issue
        jira_url = f"{jira_base_url}/rest/api/3/issue"
        
        # Use custom description if provided, otherwise generate verbose description
        if custom_description:
            verbose_description = markdown_to_adf(custom_description)
        else:
            verbose_description = generate_verbose_jira_description(subtask_description)
        
        # Add team assignment info at the beginning of the description
        team_info = {
            "type": "panel",
            "attrs": {"panelType": "info"},
            "content": [
                {
                    "type": "paragraph",
                    "content": [
                        {
                            "type": "text",
                            "text": f"🎯 Assigned to: {team_label}",
                            "marks": [{"type": "strong"}]
                        }
                    ]
                }
            ]
        }
        
        # Insert team info at the beginning of the description
        verbose_description["content"].insert(0, team_info)
        
        # Prepare the issue data with verbose description
        issue_data = {
            "fields": {
                "project": {
                    "key": jira_project_key
                },
                "summary": subtask_description,
                "description": verbose_description,
                "issuetype": {
                    "name": "Task"
                },
                "priority": {
                    "name": priority
                },
                "labels": [assigned_team, "telemetry", "eventspec"]  # Add team as label
            }
        }
        
        # Make request to JIRA API
        auth = (jira_email, jira_api_token)
        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json"
        }
        
        response = requests.post(jira_url, json=issue_data, auth=auth, headers=headers)
        
        if response.status_code == 201:
            issue = response.json()
            issue_key = issue.get('key')
            issue_url = f"{jira_base_url}/browse/{issue_key}"
            
            return jsonify({
                'success': True,
                'issueKey': issue_key,
                'issueUrl': issue_url,
                'message': f'JIRA issue {issue_key} created successfully'
            })
        else:
            error_msg = response.json().get('errors', response.text)
            return jsonify({
                'success': False,
                'error': f'JIRA API error: {error_msg}'
            }), response.status_code
            
    except Exception as e:
        print(f"Error creating JIRA issue: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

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
        
        # Get database schema context
        db_schema_content = get_database_schema_context()
        
        # Check if user is requesting CSV export
        is_csv_request = 'csv' in user_message.lower()
        
        # Check if user is requesting a chart/graph/visualization
        is_chart_request = any(word in user_message.lower() for word in ['pie', 'graph', 'visualization', 'chart'])
        
        # Process the message and determine visualization type
        visualization_type = determine_visualization_type(user_message)
        
        # Generate AI response with data sources and database context
        if is_csv_request and db_schema_content:
            # Handle CSV export request with SQL query
            response, csv_file, visualization = generate_csv_export_response(user_message, db_schema_content)
            
            return jsonify({
                'response': response,
                'visualization': visualization,
                'csv_file': csv_file,
                'data_sources_available': len(list(DATA_SOURCES_FOLDER.glob('*.csv'))) > 0,
                'database_tables_selected': len(selected_tables) > 0,
                'timestamp': datetime.now().isoformat()
            })
        elif is_chart_request and db_schema_content:
            # Handle chart/graph generation request
            response, chart_file, visualization = generate_chart_response(user_message, db_schema_content)
            
            return jsonify({
                'response': response,
                'visualization': visualization,
                'chart_file': chart_file,
                'data_sources_available': len(list(DATA_SOURCES_FOLDER.glob('*.csv'))) > 0,
                'database_tables_selected': len(selected_tables) > 0,
                'timestamp': datetime.now().isoformat()
            })
        else:
            # Normal chat response
            response = generate_ai_response(user_message, visualization_type, data_sources_content, db_schema_content)
            
            # Create visualization if requested
            visualization = None
            if visualization_type:
                visualization = create_visualization(user_message, visualization_type)
                visualizations.append(visualization)
            
            return jsonify({
                'response': response,
                'visualization': visualization,
                'data_sources_available': len(list(DATA_SOURCES_FOLDER.glob('*.csv'))) > 0,
                'database_tables_selected': len(selected_tables) > 0,
                'timestamp': datetime.now().isoformat()
            })
    
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/analysis-chat', methods=['POST'])
def process_analysis_chat():
    """Process chat messages from the Analysis Assistant (supports task generation)"""
    try:
        data = request.json
        user_message = data.get('message', '')
        
        if not user_message:
            return jsonify({'error': 'No message provided'}), 400
        
        # Get database schema context
        db_schema_content = get_database_schema_context()
        
        # Generate AI response for analysis context
        response = generate_analysis_ai_response(user_message, db_schema_content)
        
        return jsonify({
            'response': response,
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

@app.route('/api/download/<filename>', methods=['GET'])
def download_file(filename):
    """Download a file from the downloadable folder"""
    try:
        filepath = DOWNLOADABLE_FOLDER / filename
        if filepath.exists():
            # Determine MIME type based on file extension
            if filename.endswith('.csv'):
                mimetype = 'text/csv'
            elif filename.endswith('.png'):
                mimetype = 'image/png'
            elif filename.endswith('.jpg') or filename.endswith('.jpeg'):
                mimetype = 'image/jpeg'
            else:
                mimetype = 'application/octet-stream'
            
            return send_file(
                filepath, 
                as_attachment=True, 
                download_name=filename,
                mimetype=mimetype
            )
        return jsonify({'error': 'File not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/view/<filename>', methods=['GET'])
def view_file(filename):
    """View a file from the downloadable folder (inline, not as download)"""
    try:
        filepath = DOWNLOADABLE_FOLDER / filename
        if filepath.exists():
            # Determine MIME type based on file extension
            if filename.endswith('.csv'):
                mimetype = 'text/csv'
            elif filename.endswith('.png'):
                mimetype = 'image/png'
            elif filename.endswith('.jpg') or filename.endswith('.jpeg'):
                mimetype = 'image/jpeg'
            else:
                mimetype = 'application/octet-stream'
            
            return send_file(
                filepath, 
                mimetype=mimetype
            )
        return jsonify({'error': 'File not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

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

@app.route('/api/databases', methods=['GET'])
def get_databases():
    """Get list of all databases"""
    try:
        connection = mysql.connector.connect(**MYSQL_CONFIG)
        cursor = connection.cursor()
        cursor.execute("SHOW DATABASES")
        databases = [db[0] for db in cursor.fetchall()]
        
        # Filter out system databases
        databases = [db for db in databases if db not in ['information_schema', 'mysql', 'performance_schema', 'sys']]
        
        cursor.close()
        connection.close()
        
        return jsonify({'databases': databases})
    except Error as e:
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/databases/<database_name>/tables', methods=['GET'])
def get_tables(database_name):
    """Get list of tables in a specific database"""
    try:
        config = MYSQL_CONFIG.copy()
        config['database'] = database_name
        
        connection = mysql.connector.connect(**config)
        cursor = connection.cursor()
        cursor.execute("SHOW TABLES")
        tables = [table[0] for table in cursor.fetchall()]
        
        cursor.close()
        connection.close()
        
        return jsonify({'tables': tables})
    except Error as e:
        return jsonify({'error': f'Database error: {str(e)}'}), 500

@app.route('/api/tables/select', methods=['POST'])
def select_tables():
    """Select tables to include in chat context"""
    try:
        data = request.json
        database = data.get('database')
        tables = data.get('tables', [])
        
        if not database or not tables:
            return jsonify({'error': 'Database and tables are required'}), 400
        
        # Get schema for each selected table
        global selected_tables
        selected_tables = []
        
        config = MYSQL_CONFIG.copy()
        config['database'] = database
        
        connection = mysql.connector.connect(**config)
        cursor = connection.cursor()
        
        for table in tables:
            # Get table schema
            cursor.execute(f"DESCRIBE {table}")
            schema = cursor.fetchall()
            
            schema_info = {
                'database': database,
                'table': table,
                'columns': [
                    {
                        'name': col[0],
                        'type': col[1],
                        'null': col[2],
                        'key': col[3],
                        'default': col[4],
                        'extra': col[5]
                    } for col in schema
                ]
            }
            selected_tables.append(schema_info)
        
        cursor.close()
        connection.close()
        
        return jsonify({
            'success': True,
            'selected_tables': selected_tables
        })
        
    except Error as e:
        return jsonify({'error': f'Database error: {str(e)}'}), 500
    except Exception as e:
        return jsonify({'error': str(e)}), 500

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

def get_database_schema_context():
    """Get schema information for selected database tables"""
    if not selected_tables:
        return ""
    
    schema_descriptions = []
    
    for table_info in selected_tables:
        table_name = table_info['table']
        database_name = table_info['database']
        columns = table_info['columns']
        
        column_details = []
        for col in columns:
            col_desc = f"  - {col['name']} ({col['type']})"
            if col['key'] == 'PRI':
                col_desc += " [PRIMARY KEY]"
            if col['null'] == 'NO':
                col_desc += " [NOT NULL]"
            column_details.append(col_desc)
        
        schema_desc = f"=== Database Table: {database_name}.{table_name} ===\nColumns:\n" + "\n".join(column_details)
        schema_descriptions.append(schema_desc)
    
    return "\n\n".join(schema_descriptions)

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

def generate_csv_export_response(message, db_schema_content):
    """Generate SQL query using LLM, execute it, and export results as CSV"""
    try:
        # Build the system message for SQL generation
        system_message = """You are a SQL expert. Generate a MySQL query based on the user's request.
Rules:
1. Return ONLY the SQL query, no explanations or markdown
2. Use proper MySQL syntax
3. Ensure the query is safe and won't modify data (SELECT only)
4. Use the provided database schema to construct accurate queries
5. If the request is ambiguous, make reasonable assumptions based on the schema"""

        # Build the user message with schema context
        user_message = f"""Database Schema:
{db_schema_content}

User Request: {message}

Generate a MySQL SELECT query to fulfill this request."""

        # Call Azure OpenAI to generate SQL
        response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": system_message},
                {"role": "user", "content": user_message}
            ],
            temperature=0.3,
            max_tokens=500
        )
        
        sql_query = response.choices[0].message.content.strip()
        
        # Clean up the SQL query (remove markdown code blocks if present)
        if sql_query.startswith('```'):
            lines = sql_query.split('\n')
            sql_query = '\n'.join(lines[1:-1]) if len(lines) > 2 else sql_query
        sql_query = sql_query.replace('```sql', '').replace('```', '').strip()
        
        print(f"Generated SQL: {sql_query}")
        
        # Execute the SQL query
        if not selected_tables:
            return "Please select database tables first before requesting CSV exports.", None, None
        
        # Get database name from first selected table
        database_name = selected_tables[0]['database']
        
        config = MYSQL_CONFIG.copy()
        config['database'] = database_name
        
        connection = mysql.connector.connect(**config)
        cursor = connection.cursor()
        
        # Execute the query
        cursor.execute(sql_query)
        
        # Fetch results
        results = cursor.fetchall()
        column_names = [desc[0] for desc in cursor.description]
        
        # Generate CSV filename
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"query_results_{timestamp}.csv"
        filepath = DOWNLOADABLE_FOLDER / filename
        
        # Write results to CSV
        with open(filepath, 'w', newline='', encoding='utf-8') as csvfile:
            writer = csv.writer(csvfile)
            writer.writerow(column_names)
            writer.writerows(results)
        
        cursor.close()
        connection.close()
        
        # Generate brief description based on user's request
        description_system = "You are a helpful assistant. Generate a very brief description (5-8 words max) based on what the user asked for."
        description_prompt = f"""User Request: {message}

Generate a very brief description of what the user asked for (5-8 words maximum)."""

        description_response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": description_system},
                {"role": "user", "content": description_prompt}
            ],
            temperature=0.7,
            max_tokens=50
        )
        
        csv_description = description_response.choices[0].message.content.strip()
        
        # Create visualization object for the CSV file
        visualization = {
            'id': len(visualizations) + 1,
            'description': csv_description,
            'type': 'file',
            'timestamp': datetime.now().isoformat(),
            'data': {
                'filename': filename,
                'download_url': f'/api/download/{filename}',
                'rows': len(results),
                'columns': len(column_names),
                'sql_query': sql_query
            },
            'metadata': {}  # No metadata for CSV files
        }
        
        visualizations.append(visualization)
        
        # Generate simple affirmative response
        response_message = f"Done! The CSV file with {len(results)} rows is now available in your visualizations."
        
        print(f"CSV exported to: {filepath}")
        return response_message, filename, visualization
        
    except Error as e:
        error_msg = f"Database error while executing query: {str(e)}\n\nGenerated SQL was:\n```sql\n{sql_query}\n```"
        print(error_msg)
        return error_msg, None, None
    except Exception as e:
        error_msg = f"Error generating or executing SQL query: {str(e)}"
        print(error_msg)
        return error_msg, None, None

def generate_chart_response(message, db_schema_content):
    """Generate chart/graph using LLM to create SQL query and visualize results"""
    try:
        # Build the system message for SQL generation
        system_message = """You are a SQL expert. Generate a MySQL query based on the user's request.
Rules:
1. Return ONLY the SQL query, no explanations or markdown
2. Use proper MySQL syntax
3. Ensure the query is safe and won't modify data (SELECT only)
4. Use the provided database schema to construct accurate queries
5. For pie charts, the query should return exactly 2 columns: label and value
6. Limit results to reasonable numbers (e.g., TOP 10) for visualization clarity"""

        # Build the user message with schema context
        user_message = f"""Database Schema:
{db_schema_content}

User Request: {message}

Generate a MySQL SELECT query to fulfill this request. The result should be suitable for creating a pie chart or graph."""

        # Call Azure OpenAI to generate SQL
        response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": system_message},
                {"role": "user", "content": user_message}
            ],
            temperature=0.3,
            max_tokens=500
        )
        
        sql_query = response.choices[0].message.content.strip()
        
        # Clean up the SQL query (remove markdown code blocks if present)
        if sql_query.startswith('```'):
            lines = sql_query.split('\n')
            sql_query = '\n'.join(lines[1:-1]) if len(lines) > 2 else sql_query
        sql_query = sql_query.replace('```sql', '').replace('```', '').strip()
        
        print(f"Generated SQL for chart: {sql_query}")
        
        # Execute the SQL query
        if not selected_tables:
            return "Please select database tables first before requesting visualizations.", None, None
        
        # Get database name from first selected table
        database_name = selected_tables[0]['database']
        
        config = MYSQL_CONFIG.copy()
        config['database'] = database_name
        
        connection = mysql.connector.connect(**config)
        cursor = connection.cursor()
        
        # Execute the query
        cursor.execute(sql_query)
        
        # Fetch results
        results = cursor.fetchall()
        column_names = [desc[0] for desc in cursor.description]
        
        cursor.close()
        connection.close()
        
        if len(results) == 0:
            return "No data found to visualize.", None, None
        
        # Convert results to JSON format for LLM
        results_json = {
            'columns': column_names,
            'data': [list(row) for row in results]
        }
        
        # Ask LLM to format data for pie chart
        chart_system = """You are a data visualization expert. Convert the SQL query results into a JSON format suitable for creating a pie chart.
Return ONLY valid JSON with this structure:
{
    "labels": ["Label1", "Label2", ...],
    "values": [value1, value2, ...],
    "title": "Chart Title"
}"""

        chart_prompt = f"""SQL Query Results:
Columns: {column_names}
Data: {results[:20]}  

User Request: {message}

Convert this data into JSON format for a pie chart. Use the first column as labels and second column as values."""

        chart_response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": chart_system},
                {"role": "user", "content": chart_prompt}
            ],
            temperature=0.3,
            max_tokens=800
        )
        
        chart_json_str = chart_response.choices[0].message.content.strip()
        
        # Clean up JSON (remove markdown code blocks if present)
        if chart_json_str.startswith('```'):
            lines = chart_json_str.split('\n')
            chart_json_str = '\n'.join(lines[1:-1]) if len(lines) > 2 else chart_json_str
        chart_json_str = chart_json_str.replace('```json', '').replace('```', '').strip()
        
        # Parse JSON
        chart_data = json.loads(chart_json_str)
        
        # Create pie chart
        filename = create_pie_chart(chart_data)
        
        # Generate brief description
        description_system = "You are a helpful assistant. Generate a very brief description (5-8 words max) based on what the user asked for."
        description_prompt = f"User Request: {message}\n\nGenerate a very brief description (5-8 words maximum)."

        description_response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": description_system},
                {"role": "user", "content": description_prompt}
            ],
            temperature=0.7,
            max_tokens=50
        )
        
        chart_description = description_response.choices[0].message.content.strip()
        
        # Create visualization object
        visualization = {
            'id': len(visualizations) + 1,
            'description': chart_description,
            'type': 'file',
            'timestamp': datetime.now().isoformat(),
            'data': {
                'filename': filename,
                'download_url': f'/api/download/{filename}',
                'chart_type': 'pie',
                'sql_query': sql_query
            },
            'metadata': {
                'user_query': message,
                'chart_data': chart_data,
                'sql_query': sql_query
            }
        }
        
        visualizations.append(visualization)
        
        # Generate response message
        response_message = f"""I've created a pie chart based on your request.

The visualization has been added to your visualizations table and is ready for viewing."""
        
        print(f"Chart created: {filename}")
        return response_message, filename, visualization
        
    except Error as e:
        error_msg = f"Database error while generating chart: {str(e)}"
        print(error_msg)
        return error_msg, None, None
    except Exception as e:
        error_msg = f"Error generating chart: {str(e)}"
        print(error_msg)
        return error_msg, None, None

def create_pie_chart(chart_data):
    """Create a pie chart from the provided data and save to downloadable folder"""
    labels = chart_data.get('labels', [])
    values = chart_data.get('values', [])
    title = chart_data.get('title', 'Data Distribution')
    
    # Create figure and axis
    fig, ax = plt.subplots(figsize=(10, 8))
    
    # Create pie chart
    ax.pie(values, labels=labels, autopct='%1.1f%%', startangle=90)
    ax.axis('equal')  # Equal aspect ratio ensures that pie is drawn as a circle
    ax.set_title(title, fontsize=16, fontweight='bold')
    
    # Generate filename
    timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
    filename = f"pie_chart_{timestamp}.png"
    filepath = DOWNLOADABLE_FOLDER / filename
    
    # Save figure
    plt.savefig(filepath, dpi=300, bbox_inches='tight')
    plt.close(fig)
    
    print(f"Pie chart saved to: {filepath}")
    return filename

def generate_analysis_ai_response(message, db_schema_content=""):
    """Generate an AI response for Analysis Assistant (optimized for task generation and analysis)"""
    try:
        # Build the system message for Analysis Assistant
        system_message = """You are an Analysis Assistant helping users analyze their data visualizations and generate actionable tasks.

Your capabilities:
1. Analyze visualization metadata (SQL queries, chart data, user queries)
2. Generate high-level tasks with subtasks based on visualizations

When asked to generate/suggest tasks:
- Provide a brief conversational explanation (2-3 sentences max) about what you observed
- Then on a NEW LINE, provide the JSON array starting with [ and ending with ]
- The JSON must be valid and properly formatted
- Format: [{"title": "Task title", "subtasks": ["subtask 1", "subtask 2"], "source": "Visualization #X: description - brief explanation"}]
- Do NOT add any text after the JSON array

For general questions (not task generation):
- Be concise and brief (2-3 sentences)
- Answer directly without lengthy explanations

Be concise, insightful, and actionable."""

        # Build the user message with context
        user_message_with_context = message
        if db_schema_content:
            user_message_with_context = f"""Database Schema Context:
{db_schema_content}

{message}"""
        
        # Call Azure OpenAI
        response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": system_message},
                {"role": "user", "content": user_message_with_context}
            ],
            temperature=0.7,
            max_tokens=1500
        )
        
        ai_response = response.choices[0].message.content
        return ai_response
        
    except Exception as e:
        print(f"Error calling Azure OpenAI for analysis: {e}")
        return "I'm ready to help analyze your visualizations and generate tasks. Please share details about your visualizations or ask me to generate tasks based on your data."

def generate_ai_response(message, viz_type, data_sources_content="", db_schema_content=""):
    """Generate an AI response based on the message and visualization type using Azure OpenAI"""
    try:
        # Build the context for the LLM
        context_parts = []
        
        if db_schema_content:
            context_parts.append(f"Available Database Tables:\n{db_schema_content}")
        
        if data_sources_content:
            context_parts.append(f"Available Data Sources:\n{data_sources_content[:2000]}")
        
        context = "\n\n".join(context_parts) if context_parts else "No data sources currently available."
        
        # Build the system message for Visualization Bench
        system_message = """You are an AI Visualization Assistant helping users with data visualization in a PM Portal.
Your role is to:
1. Help users create charts, graphs, and visualizations from their data
2. Generate SQL queries for CSV exports and chart generation
3. Understand data sources and database tables
4. Be brief and concise (2-3 sentences max)

Note: You do NOT generate tasks. Task generation is handled by the Analysis Assistant."""

        # Build the user message with context
        user_message_with_context = f"""Context:
{context}

User Question: {message}"""
        
        # Call Azure OpenAI
        response = azure_client.chat.completions.create(
            model=AZURE_DEPLOYMENT,
            messages=[
                {"role": "system", "content": system_message},
                {"role": "user", "content": user_message_with_context}
            ],
            temperature=0.7,
            max_tokens=800
        )
        
        ai_response = response.choices[0].message.content
        
        # Add visualization confirmation if a type was detected
        if viz_type:
            viz_type_name = {
                'graph': 'graph',
                'calculation': 'calculation',
                'excel': 'Excel sheet'
            }.get(viz_type, 'visualization')
            
            ai_response += f"\n\nI've created a {viz_type_name} visualization based on your request. It has been added to your visualizations table."
        
        return ai_response
        
    except Exception as e:
        print(f"Error calling Azure OpenAI: {e}")
        # Fallback to simple response if LLM fails
        return generate_fallback_response(message, viz_type, data_sources_content, db_schema_content)

def generate_fallback_response(message, viz_type, data_sources_content="", db_schema_content=""):
    """Fallback response generator if LLM fails"""
    context_prefix = ""
    
    if db_schema_content:
        context_prefix += f"I have access to the following database tables:\n\n{db_schema_content}\n\n"
    
    if data_sources_content:
        context_prefix += f"I also have access to the following data sources:\n\n{data_sources_content[:500]}...\n\n"
    
    if viz_type == 'graph':
        return f"{context_prefix}I've created a graph visualization based on your request: '{message}'. The graph has been added to your visualizations table."
    elif viz_type == 'calculation':
        return f"{context_prefix}I've performed the calculation you requested: '{message}'. The results are available in your visualizations."
    elif viz_type == 'excel':
        return f"{context_prefix}I've created an Excel sheet based on your request: '{message}'. You can view it in your visualizations table."
    else:
        if db_schema_content or data_sources_content:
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
        'data': generate_sample_data(viz_type),
        'metadata': {}  # Empty metadata by default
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
