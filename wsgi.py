"""PythonAnywhere WSGI entry point.

In PythonAnywhere's Web tab, open the WSGI configuration file and add the
project path and environment variables before importing create_app below.
"""

import os
import sys

# Replace YOUR_USERNAME and the project path with the paths shown in your
# PythonAnywhere Files/Web tabs. Copy MYSQL_HOST and MYSQL_DATABASE from the
# PythonAnywhere Databases tab. Set the password and secret in that WSGI file;
# never commit real credentials into this repository.
PROJECT_HOME = "/home/YOUR_USERNAME/my-calisthenics-app"
if PROJECT_HOME not in sys.path:
    sys.path.insert(0, PROJECT_HOME)

# In the PythonAnywhere WSGI configuration file, set these values before the
# import (MYSQL_HOST, MYSQL_DATABASE, and frontend origin are in your dashboard):
# os.environ["MYSQL_HOST"] = "YOUR_USERNAME.mysql.pythonanywhere-services.com"
# os.environ["MYSQL_USER"] = "YOUR_USERNAME"
# os.environ["MYSQL_PASSWORD"] = "YOUR_MYSQL_PASSWORD"
# os.environ["MYSQL_DATABASE"] = "YOUR_USERNAME$calisthenics"
# os.environ["CALISTHENICS_SECRET_KEY"] = "GENERATE_A_LONG_RANDOM_SECRET"
# os.environ["FRONTEND_ORIGINS"] = "https://YOUR_FRONTEND_HOST"

from backend.app import create_app

application = create_app()
