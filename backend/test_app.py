import tempfile
import unittest
from pathlib import Path

from app import create_app


def authorize(client, token):
    client.environ_base["HTTP_AUTHORIZATION"] = f"Bearer {token}"


class DatabaseApiTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.directory.name) / "tests.sqlite3"
        self.app = create_app({
            "TESTING": True,
            "SECRET_KEY": "test-key-not-for-production",
            "DATABASE": str(self.database_path),
        })
        self.client = self.app.test_client()

    def tearDown(self):
        self.directory.cleanup()

    def trainer_signup(self, email="coach@example.com"):
        return self.client.post("/api/signup", data={
            "name": "Coach",
            "phone": "+123456789",
            "email": email,
            "password": "trainer password 123",
        })

    def client_signup(self, browser=None, email="athlete@example.com"):
        browser = browser or self.client
        return browser.post("/api/client/signup", json={
            "name": "Alex Athlete",
            "email": email,
            "phone": "555-0101",
            "password": "client password 123",
        })

    def test_signup_signin_and_trainer_data_are_authenticated(self):
        response = self.trainer_signup()
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json["accessToken"])
        unauthorized = self.client.get("/api/auth/me")
        self.assertEqual(unauthorized.status_code, 401)
        self.assertEqual(unauthorized.json, {"message": "Authentication required."})

        authorize(self.client, response.json["accessToken"])
        initialize = self.client.post("/api/data/initialize", json={
            "data": {"calisthenics-client-records": [{"id": "c1", "name": "Alex"}]},
        })
        self.assertEqual(initialize.status_code, 200)
        self.assertEqual(self.client.get("/api/data").json["data"][
            "calisthenics-client-records"
        ][0]["id"], "c1")

    def test_client_signup_is_linked_and_self_signup_requires_one_trainer(self):
        browser = self.app.test_client()
        payload = {"name": "Alex", "email": "athlete@example.com", "password": "client password 123"}
        self.assertEqual(browser.post("/api/client/signup", json=payload).status_code, 409)
        self.trainer_signup()

        signup = self.client_signup(browser)
        self.assertEqual(signup.status_code, 201)
        self.assertEqual(signup.json["client"]["name"], "Alex Athlete")
        self.assertTrue(signup.json["accessToken"])
        authorize(browser, signup.json["accessToken"])
        self.assertEqual(browser.get("/api/client/data").json["data"][
            "calisthenics-client-records"
        ][0]["id"], signup.json["client"]["id"])

    def test_client_profile_theme_password_and_logout(self):
        self.trainer_signup()
        browser = self.app.test_client()
        signup = self.client_signup(browser)
        authorize(browser, signup.json["accessToken"])

        changed_profile = browser.patch("/api/client/profile", json={
            "name": "Alex Updated",
            "age": "29",
            "gender": "Other",
        })
        self.assertEqual(changed_profile.status_code, 200)
        self.assertEqual(changed_profile.json["client"]["name"], "Alex Updated")
        self.assertEqual(browser.patch("/api/client/profile", json={"monthlyFee": "5"}).status_code, 400)
        self.assertEqual(browser.patch("/api/client/settings", json={"theme": "light"}).json["theme"], "light")

        self.assertEqual(browser.post("/api/client/password", json={
            "currentPassword": "wrong password",
            "newPassword": "new secure client password",
        }).status_code, 401)
        self.assertEqual(browser.post("/api/client/password", json={
            "currentPassword": "client password 123",
            "newPassword": "new secure client password",
        }).status_code, 200)
        self.assertEqual(browser.post("/api/client/logout").status_code, 200)
        self.assertEqual(browser.get("/api/client/auth/me").status_code, 401)

    def test_trainer_password_change_requires_current_password(self):
        signup = self.trainer_signup()
        authorize(self.client, signup.json["accessToken"])
        self.assertEqual(self.client.post("/api/password", json={
            "currentPassword": "incorrect",
            "newPassword": "new trainer password 123",
        }).status_code, 401)
        self.assertEqual(self.client.post("/api/password", json={
            "currentPassword": "trainer password 123",
            "newPassword": "new trainer password 123",
        }).status_code, 200)
        self.client.post("/api/auth/logout")
        login = self.client.post("/api/Asignin", data={
            "email": "coach@example.com",
            "password": "new trainer password 123",
        })
        self.assertEqual(login.status_code, 200)

    def test_client_call_booking_is_saved_to_trainer_data(self):
        trainer_signup = self.trainer_signup()
        authorize(self.client, trainer_signup.json["accessToken"])
        self.client.put("/api/data/calisthenics-call-bookings", json={"value": []})
        self.client.post("/api/auth/logout")

        browser = self.app.test_client()
        signup = self.client_signup(browser)
        authorize(browser, signup.json["accessToken"])
        response = browser.post("/api/client/bookings", json={
            "date": "2027-01-15",
            "time": "09:30",
            "notes": "Review my routine",
            "roomId": "aspect-calisthenics-" + "a" * 32,
        })
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json["booking"]["clientId"], signup.json["client"]["id"])

    def test_client_reset_password_requires_change_before_portal_access(self):
        trainer_signup = self.trainer_signup()
        authorize(self.client, trainer_signup.json["accessToken"])
        browser = self.app.test_client()
        signup = self.client_signup(browser)
        client_id = signup.json["client"]["id"]
        reset = self.client.post("/api/client/password-reset", json={"clientId": client_id})
        self.assertEqual(reset.status_code, 200)

        browser = self.app.test_client()
        login = browser.post("/api/client/signin", json={
            "email": "athlete@example.com",
            "password": reset.json["temporaryPassword"],
        })
        self.assertTrue(login.json["mustChangePassword"])
        authorize(browser, login.json["accessToken"])
        self.assertEqual(browser.get("/api/client/data").status_code, 403)
        changed = browser.post("/api/client/password", json={
            "newPassword": "new client password 123",
        })
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(browser.get("/api/client/data").status_code, 200)


if __name__ == "__main__":
    unittest.main()
