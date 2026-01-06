import { useEffect, useState } from "react";
import { todoApi, type Todo } from "@/api/todo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError } from "@/api/http";

export function TodoPage() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const loadTodos = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await todoApi.list();
      setTodos(res.data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTodos();
  }, []);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;

    try {
      const res = await todoApi.create({ title: newTitle.trim() });
      setTodos([res.data, ...todos]);
      setNewTitle("");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const handleToggle = async (todo: Todo) => {
    try {
      const res = await todoApi.update(todo.id, { completed: !todo.completed });
      setTodos(todos.map((t) => (t.id === todo.id ? res.data : t)));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await todoApi.delete(id);
      setTodos(todos.filter((t) => t.id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="text-xl font-semibold">待办事项</div>
        <div className="mt-1 text-sm text-muted-foreground">
          简单的待办事项管理
        </div>
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <div className="text-sm text-destructive">{error}</div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>新增待办</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="输入待办事项..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void handleCreate();
                }
              }}
            />
            <Button onClick={handleCreate} disabled={!newTitle.trim()}>
              添加
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>待办列表</CardTitle>
          <Button variant="secondary" onClick={loadTodos} disabled={loading}>
            {loading ? "加载中..." : "刷新"}
          </Button>
        </CardHeader>
        <CardContent>
          {loading && todos.length === 0 ? (
            <div className="text-sm text-muted-foreground">加载中...</div>
          ) : todos.length === 0 ? (
            <div className="text-sm text-muted-foreground">暂无待办事项</div>
          ) : (
            <div className="space-y-2">
              {todos.map((todo) => (
                <div
                  key={todo.id}
                  className="flex items-center gap-2 rounded-lg border p-3"
                >
                  <input
                    type="checkbox"
                    checked={todo.completed}
                    onChange={() => void handleToggle(todo)}
                    className="h-4 w-4"
                  />
                  <div
                    className={`flex-1 ${
                      todo.completed
                        ? "text-muted-foreground line-through"
                        : ""
                    }`}
                  >
                    {todo.title}
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => void handleDelete(todo.id)}
                  >
                    删除
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

