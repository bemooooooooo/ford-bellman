#include <algorithm>
#include <cerrno>
#include <climits>
#include <cstring>
#include <iostream>
#include <map>
#include <regex>
#include <sstream>
#include <string>
#include <vector>

#ifdef _WIN32
  #define NOMINMAX
  #include <winsock2.h>
  #include <ws2tcpip.h>
  #pragma comment(lib, "Ws2_32.lib")
  using socket_t = SOCKET;
  const socket_t INVALID_SOCKET_VALUE = INVALID_SOCKET;
  static void close_socket(socket_t s) { closesocket(s); }
#else
  #include <arpa/inet.h>
  #include <netinet/in.h>
  #include <sys/socket.h>
  #include <unistd.h>
  using socket_t = int;
  const socket_t INVALID_SOCKET_VALUE = -1;
  static void close_socket(socket_t s) { close(s); }
#endif

using namespace std;

struct Edge {
    string from;
    string to;
    int weight{};
};

struct Relaxation {
    string from, to;
    int weight{};
    long long oldDistance{};
    long long newDistance{};
    bool updated{};
    map<string, long long> distancesAfter;
};

struct Step {
    int iteration{};
    map<string, long long> distances;
    vector<Relaxation> relaxations;
};

struct Result {
    vector<Step> steps;
    map<string, long long> finalDistances;
    map<string, string> parent;
    vector<string> path;
    bool hasNegativeCycle = false;
    long long targetDistance{};
};

const long long INF = 4'000'000'000'000LL;

string jsonEscape(const string& s) {
    string out;
    for (char c : s) {
        switch (c) {
            case '\\': out += "\\\\"; break;
            case '"': out += "\\\""; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default: out += c;
        }
    }
    return out;
}

string distanceToJson(long long value) {
    if (value >= INF / 2) return "null";
    return to_string(value);
}

string readStringField(const string& json, const string& field, const string& fallback = "") {
    regex r("\\\"" + field + "\\\"\\s*:\\s*\\\"([^\\\"]*)\\\"");
    smatch m;
    if (regex_search(json, m, r)) return m[1].str();
    return fallback;
}

vector<string> readNodes(const string& json) {
    vector<string> nodes;
    regex nodesBlock("\\\"nodes\\\"\\s*:\\s*\\[(.*?)\\]", regex::icase);
    smatch block;
    if (!regex_search(json, block, nodesBlock)) return nodes;

    string content = block[1].str();
    regex item("\\\"([^\\\"]+)\\\"");
    auto begin = sregex_iterator(content.begin(), content.end(), item);
    auto end = sregex_iterator();
    for (auto it = begin; it != end; ++it) nodes.push_back((*it)[1].str());
    return nodes;
}

vector<Edge> readEdges(const string& json) {
    vector<Edge> edges;
    regex edgeRegex(
        "\\{[^{}]*\\\"from\\\"\\s*:\\s*\\\"([^\\\"]+)\\\"[^{}]*"
        "\\\"to\\\"\\s*:\\s*\\\"([^\\\"]+)\\\"[^{}]*"
        "\\\"weight\\\"\\s*:\\s*(-?\\d+)[^{}]*\\}");

    auto begin = sregex_iterator(json.begin(), json.end(), edgeRegex);
    auto end = sregex_iterator();
    for (auto it = begin; it != end; ++it) {
        Edge e;
        e.from = (*it)[1].str();
        e.to = (*it)[2].str();
        e.weight = stoi((*it)[3].str());
        edges.push_back(e);
    }
    return edges;
}

vector<string> restorePath(const string& source, const string& target, const map<string, string>& parent, const map<string, long long>& dist) {
    vector<string> path;
    auto targetDistance = dist.find(target);
    if (targetDistance == dist.end() || targetDistance->second >= INF / 2) return path;

    string current = target;
    for (int guard = 0; guard < 1000; ++guard) {
        path.push_back(current);
        if (current == source) break;
        auto it = parent.find(current);
        if (it == parent.end()) {
            path.clear();
            return path;
        }
        current = it->second;
    }
    reverse(path.begin(), path.end());
    return path;
}

Result fordBellman(const vector<string>& nodes, const vector<Edge>& edges, const string& source, const string& target) {
    map<string, long long> dist;
    map<string, string> parent;
    for (const auto& node : nodes) dist[node] = INF;
    dist[source] = 0;

    Result result;
    Step initial;
    initial.iteration = 0;
    initial.distances = dist;
    result.steps.push_back(initial);

    int n = static_cast<int>(nodes.size());
    for (int iteration = 1; iteration <= max(0, n - 1); ++iteration) {
        Step step;
        step.iteration = iteration;
        bool changed = false;

        for (const Edge& edge : edges) {
            Relaxation relax;
            relax.from = edge.from;
            relax.to = edge.to;
            relax.weight = edge.weight;
            relax.oldDistance = dist[edge.to];
            relax.newDistance = dist[edge.to];
            relax.updated = false;

            if (dist[edge.from] < INF / 2 && dist[edge.from] + edge.weight < dist[edge.to]) {
                dist[edge.to] = dist[edge.from] + edge.weight;
                parent[edge.to] = edge.from;
                relax.newDistance = dist[edge.to];
                relax.updated = true;
                changed = true;
            }
            relax.distancesAfter = dist;
            step.relaxations.push_back(relax);
        }
        step.distances = dist;
        result.steps.push_back(step);
        if (!changed) break;
    }

    for (const Edge& edge : edges) {
        if (dist[edge.from] < INF / 2 && dist[edge.from] + edge.weight < dist[edge.to]) {
            result.hasNegativeCycle = true;
            break;
        }
    }

    result.finalDistances = dist;
    result.parent = parent;
    result.targetDistance = dist[target];
    if (!result.hasNegativeCycle) result.path = restorePath(source, target, parent, dist);
    return result;
}

string resultToJson(const Result& result, const vector<string>& nodes, const vector<Edge>& edges, const string& source, const string& target) {
    ostringstream json;
    json << "{";
    json << "\"source\":\"" << jsonEscape(source) << "\",";
    json << "\"target\":\"" << jsonEscape(target) << "\",";
    json << "\"hasNegativeCycle\":" << (result.hasNegativeCycle ? "true" : "false") << ",";
    json << "\"targetDistance\":" << distanceToJson(result.targetDistance) << ",";

    json << "\"nodes\":[";
    for (size_t i = 0; i < nodes.size(); ++i) {
        if (i) json << ",";
        json << "\"" << jsonEscape(nodes[i]) << "\"";
    }
    json << "],";

    json << "\"edges\":[";
    for (size_t i = 0; i < edges.size(); ++i) {
        if (i) json << ",";
        json << "{\"from\":\"" << jsonEscape(edges[i].from) << "\",\"to\":\"" << jsonEscape(edges[i].to)
             << "\",\"weight\":" << edges[i].weight << "}";
    }
    json << "],";

    json << "\"path\":[";
    for (size_t i = 0; i < result.path.size(); ++i) {
        if (i) json << ",";
        json << "\"" << jsonEscape(result.path[i]) << "\"";
    }
    json << "],";

    json << "\"finalDistances\":{";
    for (size_t i = 0; i < nodes.size(); ++i) {
        if (i) json << ",";
        json << "\"" << jsonEscape(nodes[i]) << "\":" << distanceToJson(result.finalDistances.at(nodes[i]));
    }
    json << "},";

    json << "\"steps\":[";
    for (size_t s = 0; s < result.steps.size(); ++s) {
        const Step& step = result.steps[s];
        if (s) json << ",";
        json << "{\"iteration\":" << step.iteration << ",";
        json << "\"distances\":{";
        for (size_t i = 0; i < nodes.size(); ++i) {
            if (i) json << ",";
            json << "\"" << jsonEscape(nodes[i]) << "\":" << distanceToJson(step.distances.at(nodes[i]));
        }
        json << "},";
        json << "\"relaxations\":[";
        for (size_t r = 0; r < step.relaxations.size(); ++r) {
            const Relaxation& rel = step.relaxations[r];
            if (r) json << ",";
            json << "{\"from\":\"" << jsonEscape(rel.from) << "\",\"to\":\"" << jsonEscape(rel.to)
                 << "\",\"weight\":" << rel.weight
                 << ",\"oldDistance\":" << distanceToJson(rel.oldDistance)
                 << ",\"newDistance\":" << distanceToJson(rel.newDistance)
                 << ",\"updated\":" << (rel.updated ? "true" : "false") << ",";
            json << "\"distancesAfter\":{";
            for (size_t i = 0; i < nodes.size(); ++i) {
                if (i) json << ",";
                json << "\"" << jsonEscape(nodes[i]) << "\":" << distanceToJson(rel.distancesAfter.at(nodes[i]));
            }
            json << "}}";
        }
        json << "]}";
    }
    json << "],";

    json << "\"task\":{";
    json << "\"title\":\"Оптимизация стоимости доставки между городскими пунктами\",";
    json << "\"description\":\"Ребра графа задают изменение суммарной стоимости маршрута: положительный вес означает затраты, отрицательный вес — скидку или компенсацию. Алгоритм Форда-Беллмана находит минимальную стоимость доставки даже при наличии отрицательных ребер.\",";
    json << "\"answer\":\"Минимальная стоимость маршрута из " << jsonEscape(source) << " в " << jsonEscape(target) << ": " << distanceToJson(result.targetDistance) << " условных единиц.\"";
    json << "}";

    json << "}";
    return json.str();
}

string makeHttpResponse(const string& body, const string& status = "200 OK", const string& type = "application/json; charset=utf-8") {
    ostringstream response;
    response << "HTTP/1.1 " << status << "\r\n";
    response << "Content-Type: " << type << "\r\n";
    response << "Access-Control-Allow-Origin: *\r\n";
    response << "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n";
    response << "Access-Control-Allow-Headers: Content-Type\r\n";
    response << "Content-Length: " << body.size() << "\r\n";
    response << "Connection: close\r\n\r\n";
    response << body;
    return response.str();
}

void sendAll(socket_t client, const string& data) {
    const char* buffer = data.c_str();
    size_t total = 0;
    while (total < data.size()) {
#ifdef _WIN32
        int sent = send(client, buffer + total, static_cast<int>(data.size() - total), 0);
#else
        ssize_t sent = send(client, buffer + total, data.size() - total, 0);
#endif
        if (sent <= 0) break;
        total += static_cast<size_t>(sent);
    }
}

string receiveRequest(socket_t client) {
    string request;
    char buffer[4096];
    while (request.find("\r\n\r\n") == string::npos) {
#ifdef _WIN32
        int received = recv(client, buffer, sizeof(buffer), 0);
#else
        ssize_t received = recv(client, buffer, sizeof(buffer), 0);
#endif
        if (received <= 0) return request;
        request.append(buffer, buffer + received);
        if (request.size() > 1024 * 1024) break;
    }

    size_t headerEnd = request.find("\r\n\r\n");
    size_t contentLength = 0;
    regex lengthRegex("Content-Length:\\s*(\\d+)", regex::icase);
    smatch m;
    string headers = request.substr(0, headerEnd == string::npos ? request.size() : headerEnd);
    if (regex_search(headers, m, lengthRegex)) contentLength = static_cast<size_t>(stoul(m[1].str()));

    size_t bodyStart = headerEnd == string::npos ? request.size() : headerEnd + 4;
    while (request.size() < bodyStart + contentLength) {
#ifdef _WIN32
        int received = recv(client, buffer, sizeof(buffer), 0);
#else
        ssize_t received = recv(client, buffer, sizeof(buffer), 0);
#endif
        if (received <= 0) break;
        request.append(buffer, buffer + received);
    }
    return request;
}

string extractBody(const string& request) {
    size_t pos = request.find("\r\n\r\n");
    if (pos == string::npos) return "";
    return request.substr(pos + 4);
}

int main() {
#ifdef _WIN32
    WSADATA wsaData;
    if (WSAStartup(MAKEWORD(2, 2), &wsaData) != 0) {
        cerr << "WSAStartup failed\n";
        return 1;
    }
#endif

    socket_t serverSocket = socket(AF_INET, SOCK_STREAM, 0);
    if (serverSocket == INVALID_SOCKET_VALUE) {
        cerr << "Cannot create socket\n";
        return 1;
    }

    int opt = 1;
#ifdef _WIN32
    setsockopt(serverSocket, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));
#else
    setsockopt(serverSocket, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));
#endif

    sockaddr_in serverAddress{};
    serverAddress.sin_family = AF_INET;
    serverAddress.sin_addr.s_addr = INADDR_ANY;
    serverAddress.sin_port = htons(8080);

    if (bind(serverSocket, reinterpret_cast<sockaddr*>(&serverAddress), sizeof(serverAddress)) < 0) {
        cerr << "Bind failed. Port 8080 may be busy.\n";
        close_socket(serverSocket);
        return 1;
    }

    if (listen(serverSocket, 10) < 0) {
        cerr << "Listen failed\n";
        close_socket(serverSocket);
        return 1;
    }

    cout << "C++ Ford-Bellman server started: http://localhost:8080\n";

    while (true) {
        sockaddr_in clientAddress{};
#ifdef _WIN32
        int clientSize = sizeof(clientAddress);
#else
        socklen_t clientSize = sizeof(clientAddress);
#endif
        socket_t client = accept(serverSocket, reinterpret_cast<sockaddr*>(&clientAddress), &clientSize);
        if (client == INVALID_SOCKET_VALUE) continue;

        string request = receiveRequest(client);
        string response;

        try {
            if (request.rfind("OPTIONS", 0) == 0) {
                response = makeHttpResponse("{}", "200 OK");
            } else if (request.rfind("GET /health", 0) == 0) {
                response = makeHttpResponse("{\"status\":\"ok\",\"service\":\"ford-bellman-cpp\"}");
            } else if (request.rfind("POST /api/solve", 0) == 0) {
                string body = extractBody(request);
                vector<string> nodes = readNodes(body);
                vector<Edge> edges = readEdges(body);
                string source = readStringField(body, "source", nodes.empty() ? "" : nodes.front());
                string target = readStringField(body, "target", nodes.empty() ? "" : nodes.back());

                if (nodes.empty() || edges.empty() || source.empty() || target.empty()) {
                    response = makeHttpResponse("{\"error\":\"Invalid graph data\"}", "400 Bad Request");
                } else {
                    Result result = fordBellman(nodes, edges, source, target);
                    response = makeHttpResponse(resultToJson(result, nodes, edges, source, target));
                }
            } else {
                response = makeHttpResponse("{\"error\":\"Route not found\"}", "404 Not Found");
            }
        } catch (const exception& e) {
            response = makeHttpResponse(string("{\"error\":\"") + jsonEscape(e.what()) + "\"}", "500 Internal Server Error");
        }

        sendAll(client, response);
        close_socket(client);
    }

#ifdef _WIN32
    WSACleanup();
#endif
    return 0;
}
