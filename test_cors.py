import urllib.request
req = urllib.request.Request(
    'https://api.taostats.io/api/delegation/v1',
    headers={'Origin': 'https://adhafaiqazam-dotcom.github.io', 'Access-Control-Request-Method': 'GET'},
    method='OPTIONS'
)
resp = urllib.request.urlopen(req)
print(resp.headers)
