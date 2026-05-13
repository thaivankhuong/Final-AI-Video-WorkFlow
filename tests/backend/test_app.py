from fastapi.testclient import TestClient

from backend.app.main import create_app


def test_health_endpoint_reports_service_metadata() -> None:
    client = TestClient(create_app())

    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "ai-video-platform-api",
        "environment": "development",
    }


def test_home_dashboard_page_is_served() -> None:
    client = TestClient(create_app())

    response = client.get("/")

    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "Operator Dashboard" in response.text
    assert "/ui-assets/dashboard.js" in response.text


def test_preproduction_runs_ui_page_is_served() -> None:
    client = TestClient(create_app())

    response = client.get("/ui/preproduction-runs")

    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "Preproduction Runs" in response.text
    assert "/ui-assets/preproduction-runs.js" in response.text


def test_preproduction_runs_ui_assets_are_served() -> None:
    client = TestClient(create_app())

    response = client.get("/ui-assets/preproduction-runs.js")

    assert response.status_code == 200
    assert "fetchRuns" in response.text


def test_workflow_studio_ui_page_is_served() -> None:
    client = TestClient(create_app())

    response = client.get("/ui/workflow-studio")

    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "Workflow Studio" in response.text
    assert "/ui-assets/workflow-studio.js" in response.text


def test_workflow_studio_ui_assets_are_served() -> None:
    client = TestClient(create_app())

    response = client.get("/ui-assets/workflow-studio.js")

    assert response.status_code == 200
    assert "refreshAll" in response.text


def test_dashboard_ui_assets_are_served() -> None:
    client = TestClient(create_app())

    response = client.get("/ui-assets/dashboard.js")

    assert response.status_code == 200
    assert "loadDashboard" in response.text
