import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

class ExportarCadastros {
    static List<Map<String, Object>> tabela(Connection conn, String consulta, String... campos)
            throws SQLException {
        var linhas = new ArrayList<Map<String, Object>>();
        try (var statement = conn.createStatement(); var rows = statement.executeQuery(consulta)) {
            while (rows.next()) {
                var linha = new LinkedHashMap<String, Object>();
                for (int i = 0; i < campos.length; i++) {
                    linha.put(campos[i], rows.getObject(i + 1));
                }
                linhas.add(linha);
            }
        }
        return linhas;
    }

    public static void main(String[] args) throws Exception {
        var env = System.getenv();
        var url = env.getOrDefault("DB_URL", "jdbc:h2:file:./dados/warframe;MODE=MySQL");
        if (!(url.startsWith("jdbc:h2:file:") || url.startsWith("jdbc:mysql:"))) {
            throw new IllegalArgumentException("Informe a URL JDBC do H2 em arquivo ou do MySQL.");
        }
        if (url.startsWith("jdbc:h2:") && !url.toUpperCase(java.util.Locale.ROOT).contains(";IFEXISTS=")) {
            url += ";IFEXISTS=TRUE";
        }
        var resultado = new LinkedHashMap<String, Object>();
        resultado.put("formato", "arquivo-prime-cadastros-java");
        resultado.put("versao", 1);
        try (var conn = DriverManager.getConnection(url, env.getOrDefault("DB_USER", "sa"),
                env.getOrDefault("DB_PASSWORD", ""))) {
            conn.setReadOnly(true);
            conn.setTransactionIsolation(Connection.TRANSACTION_REPEATABLE_READ);
            conn.setAutoCommit(false);
            resultado.put("warframes", tabela(conn, "SELECT id,nome FROM warframes_prime ORDER BY id",
                    "id", "nome"));
            resultado.put("reliquias", tabela(conn, "SELECT id,codigo FROM reliquias ORDER BY id",
                    "id", "codigo"));
            resultado.put("pecas", tabela(conn, "SELECT id,nome,warframe_id FROM pecas_prime ORDER BY id",
                    "id", "nome", "warframeId"));
            resultado.put("recompensas", tabela(conn,
                    "SELECT id,peca_id,reliquia_id,raridade,chance_percentual FROM recompensas ORDER BY id",
                    "id", "pecaId", "reliquiaId", "raridade", "chancePercentual"));
            conn.rollback();
        }
        new ObjectMapper().writeValue(System.out, resultado);
    }
}
