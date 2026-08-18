import markdown
from weasyprint import HTML, CSS

input_file = r"C:\Users\User\.gemini\antigravity-ide\brain\0bdb9929-e480-4808-95b6-98585b0c1332\revenue_forecast_model.md"
output_file = r"c:\Users\User\projects\taostats-explorer\revenue_forecast_model.pdf"

with open(input_file, 'r', encoding='utf-8') as f:
    text = f.read()

# Convert markdown to html, enabling tables
html = markdown.markdown(text, extensions=['tables'])

# Basic CSS for tables and typography
css = CSS(string='''
    body { font-family: Arial, sans-serif; line-height: 1.6; margin: 2cm; }
    h1, h2, h3 { color: #333; }
    table { border-collapse: collapse; width: 100%; margin-top: 20px; margin-bottom: 20px; }
    th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
    th { background-color: #f2f2f2; }
''')

HTML(string=html).write_pdf(output_file, stylesheets=[css])
print(f"Successfully converted to {output_file}")
