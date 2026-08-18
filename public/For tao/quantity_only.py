import pandas as pd
from datetime import datetime
import os
import json



def smart_fmt(val, max_dp=8):
    if pd.isna(val) or val == "": return ""
    try:
        # Handle string inputs with commas first
        if isinstance(val, str):
            val = val.replace(',', '')
        f_val = float(val)
        if f_val == 0: return "0"
        s = "{:,.{}f}".format(f_val, max_dp)
        return s.rstrip('0').rstrip('.') if '.' in s else s
    except:
        return str(val)

def format_date(date_str):
    if pd.isna(date_str): return ""
    try:
        dt = pd.to_datetime(date_str, dayfirst=True)
        return dt.strftime("%d-%b-%Y")
    except:
        return str(date_str)

def load_configs():
    # Load Client Config
    if os.path.exists('client_config_quantity.json'):
        with open('client_config_quantity.json', 'r') as f: c_conf = json.load(f)

    # Load Statement Config
    if os.path.exists('statement_config.json'):
        with open('statement_config.json', 'r') as f: s_conf = json.load(f)
    return c_conf, s_conf

# ---------------------------------------------------------
# 2. HTML GENERATOR
# ---------------------------------------------------------
def generate_report():
    c_conf, s_conf = load_configs()
    files = c_conf['files']
    
    # READ DATA
    try:
        df_ass = pd.read_csv(files['assets'])
        df_trans = pd.read_csv(files['transactions'])
    except Exception as e:
        print(f"Error reading CSVs: {e}")
        return

    # PRE-PROCESS ASSETS
    if 'Category' not in df_ass.columns: df_ass['Category'] = 'Assets'
    
    # --- FIX FOR VALUE ERROR ---
    # Determine which column holds quantity
    qty_col = 'Quantity' if 'Quantity' in df_trans.columns else 'Amount'
    
    # Force clean this column if it exists
    if qty_col in df_trans.columns:
        # 1. Convert to string
        # 2. Remove commas
        # 3. Convert to numeric (coerce errors to NaN)
        # 4. Fill NaN with 0
        df_trans[qty_col] = df_trans[qty_col].astype(str).str.replace(',', '', regex=False)
        df_trans[qty_col] = pd.to_numeric(df_trans[qty_col], errors='coerce').fillna(0)

    # Calculate Debit/Credit if missing
    if 'Debit' not in df_trans.columns:
        def get_dr_cr(row):
            val = float(row.get(qty_col, 0))
            return (abs(val), 0) if val < 0 else (0, abs(val))
        df_trans[['Debit', 'Credit']] = df_trans.apply(lambda x: pd.Series(get_dr_cr(x)), axis=1)
    
    # Process Dates
    df_trans['DateFormatted'] = df_trans['Date'].apply(format_date)

    # HTML SETUP
    b = c_conf['branding']
    d = c_conf['client_details']
    dates = c_conf['dates']
    color = b['primary_color']
    
    css = f"""
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap');
        @page {{ size: A4 landscape; margin: 10mm; @bottom-right {{ content: "Page " counter(page) " of " counter(pages); font-size: 8pt; color: #999; }} }}
        @media print {{ body {{ -webkit-print-color-adjust: exact; }} .page-break {{ page-break-before: always; }} }}
        body {{ font-family: 'Roboto', sans-serif; font-size: 9pt; color: #333; margin: 0; background-color: {b['background_color']}; }}
        
        /* HEADER PAGE 1 */
        .p1-header {{ display: flex; flex-direction: column; border-bottom: 3px solid {color}; padding-bottom: 10px; margin-bottom: 25px; }}
        .p1-logo-row {{ margin-bottom: 20px; }}
        .logo-img {{ max-height: 55px; }}
        .p1-info-row {{ display: flex; justify-content: space-between; align-items: flex-end; }}
        .client-box {{ font-size: 10pt; line-height: 1.4; }}
        .report-meta {{ text-align: right; font-size: 10pt; }}
        
        /* HEADER PAGE 2 */
        .sub-header {{ display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid {color}; padding-bottom: 10px; margin-bottom: 25px; }}
        .sub-header-title {{ font-size: 11pt; font-weight: bold; color: {color}; }}

        /* CONTENT */
        .section-header {{ font-size: 11pt; font-weight: bold; margin-top: 10px; margin-bottom: 10px; color: {color}; border-bottom: 1px solid #ccc; padding-bottom: 5px; }}
        
        table {{ width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 20px; }}
        thead {{ display: table-header-group; }} tr {{ page-break-inside: avoid; }}
        th {{ background-color: {color}; color: white; padding: 8px 5px; text-align: left; font-size: 8pt; text-transform: uppercase; }}
        td {{ border-bottom: 1px solid #eee; padding: 6px 5px; vertical-align: middle; word-wrap: break-word; font-size: 8pt; }}
        
        .text-right {{ text-align: right; }} .bold {{ font-weight: 700; }}
        .group-header td {{ background-color: #e2e6ea; font-weight: bold; color: #495057; padding-top: 10px; }}
        .one-line {{ white-space: nowrap; }}
        
        /* Specific Widths */
        .col-asset {{ width: 70%; }} .col-qty {{ width: 30%; }}
        .t-col-date {{ width: 12%; }} .t-col-type {{ width: 15%; }} .t-col-desc {{ width: 28%; }} 
        .t-col-dr {{ width: 15%; }} .t-col-cr {{ width: 15%; }} .t-col-bal {{ width: 15%; }}
        
        .end-marker {{ text-align: center; margin-top: 30px; border: 1px dashed #ccc; padding: 10px; color: #999; font-style: italic; background: #fafafa; }}
        .final-disclaimer {{ margin-top: 50px; padding: 20px; background-color: #f8f9fa; border: 1px solid #ddd; page-break-inside: avoid; }}
        .final-disclaimer p {{ font-size: 8pt; color: #555; margin-bottom: 8px; margin-top: 0; }}
    </style>
    """
    
    html = f"""<!DOCTYPE html><html><head><title>Account Statement</title>{css}</head><body>"""
    
    # ------------------------------------------
    # PAGE 1: HEADER + HOLDINGS
    # ------------------------------------------
    html += f"""
    <div class="p1-header">
        <div class="p1-logo-row">
            <img src="{b['logo_url']}" alt="Logo" class="logo-img">
        </div>
        <div class="p1-info-row">
            <div class="client-box">
                <div style="font-size: 12pt; font-weight: bold; margin-bottom: 5px;">{d['name']}</div>
                Account: {d.get('account_number', '')}<br>
                {"<br>".join(d['address_lines'])}
            </div>
            <div class="report-meta">
                <div class="one-line"><strong>Statement Period:</strong> {dates['period']}</div>
                <div class="one-line" style="margin-top: 2px;"><strong>Generated On:</strong> {dates['generated']}</div>
            </div>
        </div>
    </div>
    """
    
    # 1. HOLDINGS
    html += '<div class="section-header">1. Portfolio Holdings</div>'
    html += """<table><thead><tr>
        <th class="col-asset">Asset Name</th>
        <th class="col-qty text-right">Balance</th>
    </tr></thead><tbody>"""
    
    cats = sorted(df_ass['Category'].dropna().unique())
    for cat in cats:
        cat_df = df_ass[df_ass['Category'] == cat]
        html += f'<tr class="group-header"><td colspan="2">{cat}</td></tr>'
        for _, row in cat_df.iterrows():
            qty = smart_fmt(row['Quantity'])
            html += f"""<tr>
                <td>{row['Asset']}</td>
                <td class="text-right bold">{qty}</td>
            </tr>"""
    html += "</tbody></table>"
    
    # ------------------------------------------
    # PAGE 2: HEADER + TRANSACTIONS
    # ------------------------------------------
    html += '<div class="page-break"></div>'
    
    html += f"""
    <div class="sub-header">
        <img src="{b['logo_url']}" alt="Logo" class="logo-img" style="max-height: 45px;">
        <div class="sub-header-title">Account Statement - {d['name']}</div>
    </div>
    """
    
    # 2. TRANSACTIONS
    html += '<div class="section-header">2. Transaction History</div>'
    
    assets = sorted(df_trans['Asset'].dropna().unique())
    if len(assets) == 0:
        html += "<p>No transactions found.</p>"
    else:
        for asset in assets:
            t_df = df_trans[df_trans['Asset'] == asset]
            
            html += f"""<div style="margin-top: 20px; margin-bottom: 5px; font-weight: bold; background-color: #f8f9fa; padding: 5px; border-left: 4px solid {color}; page-break-after: avoid;">Asset: {asset}</div>"""
            
            html += """<table><thead><tr>
                <th class="t-col-date">Date</th>
                <th class="t-col-type">Type</th>
                <th class="t-col-desc">Description</th>
                <th class="t-col-dr text-right">Debit</th>
                <th class="t-col-cr text-right">Credit</th>
                <th class="t-col-bal text-right">Balance</th>
            </tr></thead><tbody>"""
            
            for _, row in t_df.iterrows():
                dr = smart_fmt(row['Debit']) if row['Debit'] > 0 else ""
                cr = smart_fmt(row['Credit']) if row['Credit'] > 0 else ""
                bal = smart_fmt(row.get('Balance', 0))
                row_style = 'style="background-color: #f0f0f0; font-weight: bold;"' if 'Ending' in str(row['Type']) else ""
                
                html += f"""<tr {row_style}>
                    <td>{row['DateFormatted']}</td>
                    <td>{row['Type']}</td>
                    <td>{row['Description']}</td>
                    <td class="text-right" style="color: #c0392b;">{dr}</td>
                    <td class="text-right" style="color: #27ae60;">{cr}</td>
                    <td class="text-right bold">{bal}</td>
                </tr>"""
            html += "</tbody></table>"

    # FOOTER

    disclaimers = "".join([f"<p>{d}</p>" for d in s_conf['disclaimers']])
    html += f"""<div class="final-disclaimer"><h4>Important Disclaimers</h4>{disclaimers}</div>"""
    
    html += "</body></html>"
    
    with open(files['output'], 'w', encoding='utf-8') as f: f.write(html)
    print(f"Success! Generated: {files['output']}")

if __name__ == "__main__":
    generate_report()