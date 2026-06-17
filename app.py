import os
import requests
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup
import xml.etree.ElementTree as ET

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache to avoid hitting Google's servers on every single page load / request
cache = {
    "data": None,
    "last_fetched": None
}

def parse_release_notes(xml_content):
    """Parses BigQuery release notes XML feed and extracts structured update items."""
    try:
        # The XML uses the Atom namespace: 'http://www.w3.org/2005/Atom'
        namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
        root = ET.fromstring(xml_content)
        
        updates_list = []
        update_counter = 0

        for entry in root.findall('atom:entry', namespaces):
            date_title = entry.find('atom:title', namespaces).text or ""
            updated_time = entry.find('atom:updated', namespaces).text or ""
            
            # Find alternate link
            link_elem = entry.find("atom:link[@rel='alternate']", namespaces)
            if link_elem is None:
                link_elem = entry.find("atom:link", namespaces)
            
            entry_link = link_elem.get('href') if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', namespaces)
            if content_elem is None or content_elem.text is None:
                continue
                
            content_html = content_elem.text
            
            # Parse the HTML content of the entry using BeautifulSoup
            soup = BeautifulSoup(content_html, 'html.parser')
            
            current_type = "Update"
            current_elements = []
            
            # Helper to commit the collected update to the list
            def commit_update(u_type, elements, count):
                if not elements:
                    return None
                
                # Combine elements back to HTML
                html_str = "".join(str(el) for el in elements)
                
                # Clean up any leading/trailing whitespace
                html_str = html_str.strip()
                if not html_str:
                    return None
                
                # Generate unique ID
                item_id = f"{date_title.replace(' ', '_').replace(',', '')}_{count}"
                
                # Clean type (e.g. Announcement, Feature, Deprecation, Issue)
                u_type = u_type.strip()
                
                # Extract a plain text snippet for Twitter / search purposes
                text_snippet = BeautifulSoup(html_str, 'html.parser').get_text(separator=' ').strip()
                # Remove extra spaces
                text_snippet = " ".join(text_snippet.split())
                
                return {
                    "id": item_id,
                    "date": date_title,
                    "updated": updated_time,
                    "type": u_type,
                    "content_html": html_str,
                    "text_snippet": text_snippet,
                    "link": entry_link
                }

            # Iterate through child elements of the parsed content
            # The structure is typically <h3>Type</h3> followed by one or more sibling tags (p, ul, etc.)
            for child in soup.contents:
                if child.name == 'h3':
                    # If we already have accumulated elements, save them as the previous update type
                    parsed_update = commit_update(current_type, current_elements, update_counter)
                    if parsed_update:
                        updates_list.append(parsed_update)
                        update_counter += 1
                    
                    # Start a new update section
                    current_type = child.get_text()
                    current_elements = []
                else:
                    if child.name is not None or str(child).strip():
                        current_elements.append(child)
            
            # Commit the last update section of the entry
            parsed_update = commit_update(current_type, current_elements, update_counter)
            if parsed_update:
                updates_list.append(parsed_update)
                update_counter += 1

        return updates_list

    except Exception as e:
        print(f"Error parsing XML content: {e}")
        return []

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if force_refresh or cache["data"] is None:
        try:
            response = requests.get(FEED_URL, timeout=15)
            response.raise_for_status()
            
            updates = parse_release_notes(response.content)
            if updates:
                cache["data"] = updates
                import datetime
                cache["last_fetched"] = datetime.datetime.now().isoformat()
            else:
                if cache["data"] is None:
                    return jsonify({"error": "Failed to parse release notes"}), 500
        except Exception as e:
            if cache["data"] is None:
                return jsonify({"error": f"Failed to fetch release notes: {str(e)}"}), 500
            # If fetch fails but we have cached data, return the cache with a warning
            return jsonify({
                "updates": cache["data"],
                "last_fetched": cache["last_fetched"],
                "warning": f"Could not refresh; using cached data. Error: {str(e)}"
            })
            
    return jsonify({
        "updates": cache["data"],
        "last_fetched": cache["last_fetched"]
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
